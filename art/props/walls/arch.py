"""Kinds stonearch (0 snow railway, 1 coast road), stonepier and tunnel, all of dressed stone. python art/props/walls/arch.py [kind] [--look]"""
import json
import math
import sys

import numpy as np

import hf
import wl
from wl import M, Ry, Rz, Soup, box, grid, lay, quad, strip, total

A = 'mason_ashlar'
BLOCKS = json.loads((hf.RAW / 'ashlar.json').read_text())
GRANITE, LIME = np.array((0.60, 0.61, 0.62)), np.array((1.0, 0.93, 0.78))
SNOW = np.array((1.0, 1.0, 1.0))


def block(f, i, tone=1.0):
    """Four corners that show one whole block of the sheet: f = bottom left, bottom right, top right, top left."""
    x, y, w, h = BLOCKS[i % len(BLOCKS)]
    e = 0.012
    k = wl.TILE[A]
    return quad(*f, A, uv=[(a / k, b / k) for a, b in ((x + e, y + e), (x + w - e, y + e), (x + w - e, y + h - e), (x + e, y + h - e))], along=np.subtract(f[1], f[0]), colour=tone)


def bar(x0, x1, y0, y1, z0, z1, tone, sheet=A, u=(0, 0), skip='', long=0):
    return box(x0, x1, y0, y1, z0, z1, sheet, u, skip, tone, long)


def curve(rx, ry, y, n):
    """Points of an arch from left to right, crown at y + ry."""
    return [(-math.cos(math.pi * i / n) * rx, y + math.sin(math.pi * i / n) * ry) for i in range(n + 1)]


def voussoirs(pts, rx, ry, y, z, deep, thick, side, tone, key=True):
    """Ring of wedge stones around an arch, standing `thick` proud of the wall at z."""
    out, n = [], len(pts) - 1
    for i in range(n):
        q = []
        for p in (pts[i], pts[i + 1]):
            nx, ny = p[0] / rx ** 2, (p[1] - y) / ry ** 2
            l = math.hypot(nx, ny)
            k = deep * (1.25 if key and i == n // 2 else 1.0)
            q.append(((p[0] + nx / l * k), (p[1] + ny / l * k)))
        a, b, c, d = pts[i], pts[i + 1], q[1], q[0]
        t = side * (z + thick * (1.6 if key and i == n // 2 else 1.0))
        f = [(*a, t), (*b, t), (*c, t), (*d, t)]
        k = tone * (0.92 + 0.13 * ((i * 7) % 5) / 4)
        out.append(block(f if side > 0 else [f[1], f[0], f[3], f[2]], i * 3 + (side < 0), k))
        g = [(*d, t), (*c, t), (*c, side * z), (*d, side * z)]
        out.append(quad(*(g if side > 0 else g[::-1]), A, (i, 0.1), colour=k * 0.9))
    return total(out)


def drift(x0, x1, z, half, y, high, seed, n):
    """Snow lying along a wall top or a cornice."""
    f = wl.noise(seed)
    P = [[(x, y + (0 if j in (0, 2) else high * (1 + 0.45 * f(x * 1.3))), z + half * (1 - j)) for j in range(3)] for x in np.linspace(x0, x1, n + 1)]
    return grid(P, 'mason_snow', lambda i, j: (P[i][j][0], j * half), 1.0)


def arch(look, L, H, D, step):
    """Span with its middle at the origin of the prop: deck at H, springing below."""
    tone = GRANITE if look == 0 else LIME
    n = (16, 10, 6)[step]
    if look == 0:
        r, crown, w = L - 1.7, 0.7, D - 0.35
        rx, ry, y = r, r, crown - r
        foot = y - 1.2
    else:
        rx, ry, w = L - 1.7, min(L - 1.7, 6.6), D - 0.25
        y, foot = 0.05 - ry, 0.05 - ry
    pts, out = curve(rx, ry, y, n), []
    top = H - 0.3
    shade = lambda a, b, s: tone * (0.80 + 0.20 * min(1.0, max(0.0, (b - foot) / 6)))
    for s in (1, -1):
        wall = strip(pts, [(p[0], top) for p in pts])
        wall += [((-L, foot), (-rx, foot), (-rx, top)), ((-L, foot), (-rx, top), (-L, top)), ((rx, foot), (L, foot), (L, top)), ((rx, foot), (L, top), (rx, top))]
        out.append(lay(wall, s, w, A, (1, 0.7 * (s < 0), -foot % 0.45), shade))
    under = [[(p[0], p[1], z) for z in (w, -w)] for p in pts]
    run = [math.pi * i / n * (rx + ry) / 2 for i in range(n + 1)]
    out.append(grid(under, A, lambda i, j: (2 * w * j, run[i]), tone * 0.62))
    b = out[-1]
    down = b.n[:, 0, 1] > 0
    if down.any():
        b = Soup(b.p[:, ::-1], -b.n[:, ::-1], b.t[:, ::-1], b.c[:, ::-1], b.g[:, ::-1], b.s)
        out[-1] = b
    if y > foot:
        out += [quad((s * rx, foot, s * w), (s * rx, foot, -s * w), (s * rx, y, -s * w), (s * rx, y, s * w), A, colour=tone * 0.6) if s < 0 else quad((rx, foot, -w), (rx, foot, w), (rx, y, w), (rx, y, -w), A, colour=tone * 0.6) for s in (1, -1)]
    out += [quad((s * L, foot, s * w), (s * L, foot, -s * w), (s * L, H + 0.02, -s * w), (s * L, H + 0.02, s * w), A, colour=tone * 0.7) for s in (1, -1)]
    rail = H + (0.9 if look == 0 else 0.92)
    for s in (1, -1):
        if step < 2:
            out.append(voussoirs(curve(rx, ry, y, 21 if step == 0 else n), rx, ry, y, w, 0.85, 0.09, s, tone))
        e = D + (0.30 if look == 0 else 0.02)
        lo, hi = sorted((s * (w - 0.02), s * e))
        out.append(bar(-L, L, H - 0.34, H + 0.02, lo, hi, tone * 1.05 if look == 0 else tone, u=(0, 0.02), skip='z' if s > 0 else 'Z'))
        if step == 0:
            m = 18 if look == 0 else 12
            for i in range(m):
                x = -L + 2 * L * (i + 0.5) / m
                lo, hi = sorted((s * w, s * (e - 0.10)))
                out.append(bar(x - 0.16, x + 0.16, H - 0.66, H - 0.34, lo, hi, tone * 0.95, u=(x, 0.05), skip='Y' + ('z' if s > 0 else 'Z')))
        c = s * (e - 0.21)
        out.append(bar(-L, L, H + 0.02, rail - 0.10, c - 0.17, c + 0.17, tone, u=(L * 0.3, 0.45), skip='yY'))
        m = (6, 1, 1)[step]
        for i in range(m):
            a, b = -L + 2 * L * i / m, -L + 2 * L * (i + 1) / m
            d = 0.005 if step == 0 else 0
            out.append(bar(a + d, b - d, rail - 0.10, rail + 0.06, c - 0.25, c + 0.25, tone * (1.0 + 0.10 * ((i * 5) % 3 - 1)), u=(i * 0.8, 0.5), skip='' if step == 0 else 'y'))
        if step == 0:
            for x in (-L + 0.36, 0.0):
                out.append(bar(x - 0.36, x + 0.36, H, rail + 0.10, c - 0.27, c + 0.27, tone * 1.05, u=(x, 0.0), skip='y'))
                out.append(bar(x - 0.42, x + 0.42, rail + 0.10, rail + 0.24, c - 0.33, c + 0.33, tone, u=(x, 0.1), skip=''))
        if look == 0:
            out.append(drift(-L, L, c, 0.24, rail + 0.06, 0.12, 3 + s, (12, 4, 2)[step]))
    if look == 0:
        zs = [D - 0.1, D - 0.9, 0.9 - D, 0.1 - D]
        P = [[(x, H + (0.12 if abs(z) > D - 0.2 else 0), z) for z in zs] for x in (-L, L)]
        out.append(grid(P, 'mason_snow', lambda i, j: (P[i][j][0], P[i][j][2]), 0.92))
    else:
        out.append(quad((-L, H, D - 0.38), (L, H, D - 0.38), (L, H, 0.38 - D), (-L, H, 0.38 - D), 'mason_concrete', (0.4, 0.3), colour=(0.40, 0.39, 0.38)))
        if step == 0:
            for s in (1, -1):
                out += [bar(-L + i * 1.8 + 0.01, -L + i * 1.8 + 1.79, H, H + 0.12, *sorted((s * (D - 0.95), s * (D - 0.36))), tone * (0.85 + 0.05 * (i % 3)), 'mason_concrete', u=(i * 0.7, 0.2), skip='yxX' + ('Z' if s > 0 else 'z')) for i in range(10)]
    return total(out)


def torn(look, L, H, D, step):
    """What a bomb leaves of a span: the feet of the arch on both piers."""
    tone = GRANITE if look == 0 else LIME
    r = L - 1.7
    rx, ry, w, y = (r, r, D - 0.35, 0.7 - r) if look == 0 else (r, min(r, 6.6), D - 0.25, 0.05 - min(r, 6.6))
    foot, rail = y - 1.2 if look == 0 else y, H + (0.9 if look == 0 else 0.92)
    n, m = ((9, 9), (4, 3), (3, 2))[step]
    zs = np.linspace(w, -w, (7, 3, 2)[step])

    def side(seed, t0):
        f, out = wl.noise(seed), []
        pts = [(-math.cos(t) * rx, y + math.sin(t) * ry) for t in np.linspace(0, t0, n + 1)]
        x1, y1 = pts[-1]
        rough = lambda b, z: 0.42 * f(b * 1.7 + z * 0.9) + 0.22 * f(b * 4.1 - z * 2.3)
        ys = np.linspace(y1, H, m + 1)
        edge = [[(x1 - 1.3 * (b - y1) / (H - y1) + (rough(b, z) if j else 0), b, z) for z in zs] for j, b in enumerate(ys)]
        low = [(-rx, foot)] * (y > foot) + pts
        for s, k in ((1, 0), (-1, -1)):
            line = low + [e[k][:2] for e in edge[1:]]
            t = [q for a, b in zip(line, line[1:]) for q in (((-L, a[1]), a, b), ((-L, a[1]), b, (-L, b[1])))]
            out.append(lay(t, s, w, A, (1, 0.7 * (s < 0), -foot % 0.45), lambda a, b, s: tone * (0.80 + 0.20 * min(1.0, max(0.0, (b - foot) / 6)))))
        turned = lambda s: s if s.n[:, 0, 0].mean() > 0 else Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s)
        out.append(turned(grid([[(*p, z) for z in (w, -w)] for p in low], A, lambda i, j: (2 * w * j, i * r * t0 / n), tone * 0.62)))
        out.append(turned(grid(edge, 'mason_stone', lambda i, j: (zs[j], edge[i][0][1]), tone * 0.8)))
        out.append(quad((-L, foot, -w), (-L, foot, w), (-L, H, w), (-L, H, -w), A, colour=tone * 0.7))
        road = [(e[0], H + 0.004, e[2]) for e in edge[-1]]
        out += [quad((-L, H + 0.004, a[2]), a, b, (-L, H + 0.004, b[2]), 'mason_snow' if look == 0 else 'mason_concrete', (0.4, 0.3), colour=0.92 if look == 0 else 0.4) for a, b in zip(road, road[1:])]
        for s in (1, -1):
            x2 = edge[-1][0 if s > 0 else -1][0]
            e = D + (0.30 if look == 0 else 0.02)
            c = s * (e - 0.21)
            if step < 2:
                out.append(voussoirs(pts[:-1] if step == 0 else pts, rx, ry, y, w, 0.85, 0.09, s, tone, False))
            out.append(bar(-L, x2 - 0.12, H - 0.34, H + 0.02, *sorted((s * (w - 0.02), s * e)), tone, u=(0, 0.02), skip='z' if s > 0 else 'Z'))
            out.append(bar(-L, x2 - 0.75, H + 0.02, rail - 0.10, c - 0.17, c + 0.17, tone, u=(L * 0.3, 0.45), skip='y'))
            out.append(bar(-L, x2 - 1.15, rail - 0.10, rail + 0.06, c - 0.25, c + 0.25, tone, u=(0, 0.5)))
            if step == 0:
                out.append(bar(-L, -L + 0.72, H, rail + 0.10, c - 0.27, c + 0.27, tone, skip='yx'))
                out.append(bar(-L, -L + 0.78, rail + 0.10, rail + 0.24, c - 0.33, c + 0.33, tone, u=(0, 0.1), skip='x'))
            if look == 0:
                out.append(drift(-L, x2 - 1.2, c, 0.24, rail + 0.06, 0.12, seed + s, (4, 2, 1)[step]))
        if step == 0:
            g = np.random.default_rng(seed)
            for i in range(9):
                j, k = int(g.integers(1, m)), int(g.integers(0, len(zs)))
                q, a = np.array(edge[j][k]), g.uniform(0.18, 0.34)
                out.append(bar(-0.5, a, -0.2, 0.2, -0.32, 0.32, tone * g.uniform(0.85, 1.0), u=(i * 0.9, 0.05), skip='x').move(M(Rz(g.normal(0, 0.12)) @ Ry(g.normal(0, 0.15)), q[0], q[1], q[2] * 0.86)))
        return total(out)
    return side(21, 0.78) + side(34, 0.62).move(M(Ry(math.pi)))


def pier(look, hx, hy, hz, step):
    """look 0 snow, 1 snow with quoins, 2 coast. Stands from y = 0, its footing 1.5 m deeper."""
    tone, H, out = LIME if look == 2 else GRANITE, 2 * hy, []
    wet = lambda s: s.paint(lambda p, n: np.array([[1 - 0.35 * math.exp(-max(q[1] - 1, 0) / 2.2)] * 3 for q in p]))

    def prism(y0, y1, a0, a1, b0, b1, u=0.0):
        c0, c1 = [(-a0, b0), (a0, b0), (a0, -b0), (-a0, -b0)], [(-a1, b1), (a1, b1), (a1, -b1), (-a1, -b1)]
        return total([quad((c0[i][0], y0, c0[i][1]), (c0[(i + 1) % 4][0], y0, c0[(i + 1) % 4][1]), (c1[(i + 1) % 4][0], y1, c1[(i + 1) % 4][1]), (c1[i][0], y1, c1[i][1]), A, (u + i * 0.9, (y0 + 9) % 0.45), colour=tone * (1 if i % 2 == 0 else 0.9)) for i in range(4)])

    def slab(y0, y1, a, b, k=1.0):
        return box(-a, a, y0, y1, -b, b, A, u=(0.2, 0.0), colour=np.minimum(1.0, tone * k))
    if look == 2:
        t = 0.045
        g = lambda y: (H - y) * t
        out.append(prism(-1.5, H - 0.4, hx + g(-1.5), hx + g(H - 0.4), hz + g(-1.5), hz + g(H - 0.4)))
        out.append(slab(H - 0.45, H, hx + 0.26, hz + 0.26, 1.05))
        if step < 2:
            out.append(slab(-1.5, 0.95, hx + g(0) + 0.34, hz + g(0) + 0.34, 0.86))
        if step == 0:
            out.append(slab(0.95, 1.10, hx + g(0) + 0.24, hz + g(0) + 0.24, 0.95))
        corners, base, low, high = 0.62, lambda y: (hx + g(y), hz + g(y)), 1.1, H - 0.5
    else:
        spring, b = max(H - 7.7, H * 0.4), 0.028
        g = lambda y: (spring - y) * b
        out.append(prism(-1.5, spring, hx + g(-1.5), hx, hz + g(-1.5), hz))
        out.append(prism(spring, H + 0.2, hx - 0.02, hx - 0.02, hz - 0.35, hz - 0.35, 0.5))
        out.append(quad((0.02 - hx, H + 0.2, hz - 0.35), (hx - 0.02, H + 0.2, hz - 0.35), (hx - 0.02, H + 0.2, 0.35 - hz), (0.02 - hx, H + 0.2, 0.35 - hz), 'mason_snow'))
        out.append(slab(spring - 0.25, spring + 0.25, hx + 0.35, hz + 0.35, 1.08))
        if step < 2:
            out.append(slab(-1.5, 2.2, hx + g(1.5) + 0.42, hz + g(1.5) + 0.42, 0.88))
        if step == 0:
            out.append(slab(2.2, 2.42, hx + g(1.5) + 0.30, hz + g(1.5) + 0.30, 1.0))
        for s in (1, -1):
            out.append(drift(-hx - 0.34, hx + 0.34, s * (hz + 0.0), 0.34, spring + 0.25, 0.16, 11 + s, (4, 2, 1)[step]))
        corners, base, low, high = 0.8 if look == 1 else 0.62, lambda y: (hx + g(y), hz + g(y)), 2.42, spring - 0.3
    if step == 0:
        n = int((high - low) / 0.45)
        n = min(n, 32)
        d = (high - low) / n
        for i in range(n):
            y0, y1 = low + d * i + 0.012, low + d * (i + 1) - 0.012
            for sx in (1, -1):
                for sz in (1, -1):
                    if look != 1 and (i + (sx > 0)) % 2:
                        continue
                    long = corners * (1.0 if (i + (sz > 0)) % 2 else 0.62)
                    a, b_ = base(y0)
                    p = 0.05
                    x0, x1, z0, z1 = sx * (a + p), sx * (a - long), sz * (b_ + p), sz * (b_ - (corners * 1.62 - long))
                    front = [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)]
                    side = [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)]
                    k = np.minimum(1.0, tone * (0.98 + 0.12 * ((i * 3 + sx + sz) % 4) / 3))
                    out += [block(front if sx * sz > 0 else [front[1], front[0], front[3], front[2]], i * 5 + sx + 2 * sz, k), block(side if sx * sz > 0 else [side[1], side[0], side[3], side[2]], i * 7 + sx, k * 0.95)]
    return wet(total(out))


SPAN, SPRING, CLEAR = 6.15, 4.2, 7.8


def behind(s):
    """The other side of a face that looks along +z."""
    return Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s).at(0, 0, -0.04)


def vault(n, r=0.0):
    return [(-math.cos(math.pi * i / n) * (SPAN - r), SPRING + math.sin(math.pi * i / n) * (CLEAR - SPRING - r)) for i in range(n + 1)]


def smoky(across):
    """Stone of a road tunnel with the exhaust of its traffic along the crown. The dark in it comes from the light, not from here."""
    return LIME * (1 - 0.28 * math.exp(-(across / 1.8) ** 2))


def tunnel(look, L, hy, D, step):
    """0 vault, its hill is drawn by view/env/terrain/ledges.ts, 1 side wall, 2 wing of a portal, 3 the other wing with the arch on its -X side."""
    tone, H, out = LIME, 2 * hy, []
    n = (18, 10, 6)[step]
    if look == 0:
        off = SPRING - CLEAR - SPRING

        def shell(r, x0, x1, m):
            P = [[(x, y + off, z) for x in (x0, x1)] for z, y in vault(m, r)]
            s = grid(P, A, lambda i, j: (P[i][j][0], i * 10.6 / m), lambda x, y, z: smoky(z))
            return s if s.n[len(s) // 2, 0, 1] < 0 else Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s)
        out.append(shell(0, -L, L, n))
        if step < 2:
            for x in (-L + 0.4, 0.4):
                out.append(shell(0.16, x, x + 0.9, n))
                for e, s in ((x, -1), (x + 0.9, 1)):
                    a, b = vault(n, 0.0), vault(n, 0.16)
                    out += [quad(*[(e, p[1] + off, p[0]) for p in ((a[i], a[i + 1], b[i + 1], b[i]) if s > 0 else (a[i + 1], a[i], b[i], b[i + 1]))], A, colour=tone * 0.95) for i in range(n)]
        out.append(quad((-L, H - 0.3, D), (L, H - 0.3, D), (L, H - 0.3, -D), (-L, H - 0.3, -D), 'mason_plaster', colour=(0.33, 0.31, 0.15)))
        return total(out)
    if look == 1:
        out.append(quad((-L, -0.3, D), (L, -0.3, D), (L, SPRING + 1.25, D), (-L, SPRING + 1.25, D), A, (0.2, 0.0), colour=tone))
        q = out[-1]
        q.c = np.where(q.p[..., 1:2] < 1, tone * 0.72, tone)
        out.append(behind(q))
        out.append(bar(-L, L, 0.0, 0.95, D, D + 0.18, tone * 0.8, 'mason_concrete', skip='yzxX'))
        if step < 2:
            out.append(bar(-L, L, SPRING + 0.98, SPRING + 1.25, D, D + 0.24, tone * 1.04, u=(0, 0.05), skip='zxX'))
            out += [bar(x - 0.45, x + 0.45, 0, SPRING + 0.98, D, D + 0.16, tone, u=(x, 0), skip='yzY') for x in (-L + 0.85, 0.85)]
        return total(out)
    damp = lambda s: s.paint(lambda p, q: np.array([[1 - 0.35 * math.exp(-max(a[1], 0) / 1.2)] * 3 for a in p]))
    e = [-L - 12.4, L] if look == 3 else [-L, L]
    out.append(bar(-L, L, -0.8, H - 0.2, -D, D - 0.2, tone, u=(0.1, 0.1), skip='yY'))
    m = (7, 1, 1)[step] if look == 2 else (15, 1, 1)[step]
    for y0, y1, d, k in ((H - 0.26, H + 0.16, 0.15, 1.05), (H - 1.87, H - 1.53, 0.04, 0.95)):
        for i in range(m):
            a, b = e[0] - (0.15 if look == 2 else 0) + (e[1] + 0.15 - e[0] + (0.15 if look == 2 else 0)) * i / m, e[0] - (0.15 if look == 2 else 0) + (e[1] + 0.15 - e[0] + (0.15 if look == 2 else 0)) * (i + 1) / m
            out.append(bar(a + 0.004 * (m > 1), b - 0.004 * (m > 1), y0, y1, -D - d, D + d, tone * (k + 0.04 * (i % 3 - 1)), u=(i * 0.9, 0.02), skip=''))
    if step < 2:
        out.append(bar(-L - 0.1, L + 0.1, -0.8, 1.2, -D - 0.05, D + 0.05, tone * 0.85, u=(0.3, 0), skip='y'))
        for x in (-L + 0.8, L - 0.8):
            f = [(x - 0.75, -0.8), (x + 0.75, -0.8), (x + 0.62, H - 1.9), (x - 0.62, H - 1.9)]
            z0, z1 = D + 0.42, D + 0.16
            out.append(quad((*f[0], z0), (*f[1], z0), (*f[2], z1), (*f[3], z1), A, (x, 0), colour=tone))
            out.append(quad((*f[1], z0), (*f[1], D - 0.25), (*f[2], D - 0.25), (*f[2], z1), A, (0.3, 0), colour=tone * 0.95))
            out.append(quad((*f[0], D - 0.25), (*f[0], z0), (*f[3], z1), (*f[3], D - 0.25), A, (0.3, 0), colour=tone * 0.95))
    if look == 3:
        c = -L - 6.2
        pts = vault(n)
        face = lay(strip(pts, [(p[0], H - 0.2) for p in pts]), 1, D - 0.2, A, (1, 0.4, 0.1), lambda x, y, s: tone)
        face += lay([((-6.2, SPRING), pts[0], (-6.2, H - 0.2)), (pts[0], (pts[0][0], H - 0.2), (-6.2, H - 0.2)), (pts[-1], (6.2, SPRING), (6.2, H - 0.2)), (pts[-1], (6.2, H - 0.2), (pts[-1][0], H - 0.2))], 1, D - 0.2, A, (1, 0.4, 0.1), lambda x, y, s: tone)
        P = [[(x, y, z) for z in (D - 0.2, -2 * D)] for x, y in pts]
        s = grid(P, A, lambda i, j: (2.6 * j, i * 10.6 / n), lambda x, y, z: smoky(x))
        s = s if s.n[len(s) // 2, 0, 1] < 0 else Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s)
        back = quad((6.2, H - 2.6, -D), (-6.2, H - 2.6, -D), (-6.2, H, -D), (6.2, H, -D), A, colour=tone * 0.8)
        ring = [voussoirs(vault(23 if step == 0 else n), SPAN, CLEAR - SPRING, SPRING, D - 0.2, 0.86, 0.14, 1, tone)] if step < 2 else []
        sign = [bar(-1.7, 1.7, H - 3.9, H - 2.8, D - 0.2, D - 0.06, np.minimum(1, tone * 1.1), 'mason_concrete', skip='z')] if step < 2 else []
        over = Soup(*(getattr(s, q)[:, ::-1] * (-1 if q == 'n' else 1) for q in 'pntcg'), s.s).at(0, 0.05, 0)
        out += [q.at(c) for q in [face, behind(face), s, over, back] + ring + sign]
    return damp(total(out))


KINDS = {
    'stonearch': [(0, (10, 1.3, 4)), (1, (9, 0.75, 6))],
    'stonepier': [(0, (1.7, 5.3, 3.7)), (0, (1.7, 13.5, 3.7)), (0, (1.7, 16.5, 3.7)), (0, (1.7, 19.0, 3.7)), (1, (2.5, 16.5, 4.3)), (2, (1.75, 4.5, 5.7)), (2, (1.75, 6.0, 5.7))],
    'tunnel': [(0, (7.0, 3.8, 13.0)), (1, (7.0, 8.2, 0.6)), (2, (5.4, 9.0, 0.9)), (3, (5.4, 9.0, 0.9))],
}


def build(kind):
    make = {'stonearch': lambda l, s, i: arch(l, s[0], 2 * s[1], s[2], i), 'stonepier': lambda l, s, i: pier(l, *s, i), 'tunnel': lambda l, s, i: tunnel(l, *s, i)}[kind]
    out = {f'v{k}': tuple(make(l, s, i) for i in range(3)) for k, (l, s) in enumerate(KINDS[kind])}
    if kind == 'stonearch':
        out |= {f'v{k}x': tuple(torn(l, s[0], 2 * s[1], s[2], i) for i in range(3)) for k, (l, s) in enumerate(KINDS[kind])}
    return out


if __name__ == '__main__':
    jobs, v = [], {}
    kinds = [a for a in sys.argv[1:] if a[0] != '-'] or list(KINDS)
    for kind in kinds:
        v[kind] = build(kind)
        for n, l in v[kind].items():
            print(f'{kind} {n:5}', ' / '.join(str(len(s)) for s in l), 'y', round(float(l[0].p[..., 1].min()), 2), round(float(l[0].p[..., 1].max()), 2))
        if '--look' not in sys.argv:
            wl.finish(kind, v[kind])
            print('size:', json.dumps([k[1] for k in KINDS[kind]]))
    if '--look' in sys.argv:
        import view
        out = hf.RAW.parent / 'look'
        a, p, t = (v.get(k) or build(k) for k in KINDS)
        for i in range(3):
            snow = total([a['v0'][i].at(x, 33) for x in (-10, 10)] + [p['v2'][i].at(x, 33 + 2.6 - 33 - 2.6) for x in (-20, 0)] + [p['v4'][i].at(20)])
            jobs.append((out / f'arch_snow{i}.jpg', snow, (-22, 27, 38), (0, 24, 0), {'size': (1300, 760), 'fov': 50}))
            coast = total([a['v1'][i].at(x, 9) for x in (-18, 0, 18)] + [p['v5'][i].at(x, -7.5 + 7.5) for x in (-9, 9)])
            jobs.append((out / f'arch_coast{i}.jpg', coast, (-20, 7, 27), (0, 6, 0), {'size': (1300, 760), 'fov': 50}))
            jobs.append((out / f'arch_torn{i}.jpg', total([a['v0x'][i].at(0, 9), a['v0'][i].at(20, 9), a['v1x'][i].at(0, 9, 24), a['v1'][i].at(18, 9, 24)]), (-14, 15, 48), (3, 8, 8), {'size': (1300, 760), 'fov': 50}))
            port = total([t['v2'][i].at(-11.6), t['v3'][i].at(11.6)] + [t['v0'][i].move(M(Ry(math.pi / 2), 0, CLEAR - SPRING + 0.0 + SPRING - 0.0 - (CLEAR - SPRING) + 0.0, -7.9))] + [t['v1'][i].move(M(Ry(-e * math.pi / 2), e * 6.7, 0, -7.9)) for e in (1, -1)])
            jobs.append((out / f'arch_port{i}.jpg', port, (-9, 4, 24), (0, 6, 0), {'size': (1300, 760), 'fov': 50}))
        view.draw_all(jobs)
