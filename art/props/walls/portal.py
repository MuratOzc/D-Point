"""Kind railtunnel, the tunnel at the end of the snow railway: 0 and 1 piers of the portal, 2 and 3 its wing walls, 4 and 5 halves of the vault, 6 the crown, from 7 on the pieces of the rockfall that closes it.
All in the frame of the portal: x along its front, z out of the mountain, y = 0 the floor. python art/props/walls/portal.py [--look]"""
import json
import math
import shutil
import subprocess
import sys

import numpy as np

import hf
import wl
from arch import A, GRANITE, bar, curve, drift, voussoirs
from wl import M, Rx, Ry, Rz, Soup, grid, lay, noise, part, quad, rod, strip, total

R, SPRING, RISE = 3.35, 3.0, 3.45
W, SEAM, EAVE, RAIL, DEEP = 8.2, 6.9, 9.2, 10.4, 2.2
LONG, HEAP, BROKEN = 46.0, 20.0, 26.8
FOOT = -0.6
GAUGE, SLEEPER = 0.7175, 0.62
BALLAST, SNOW, TIMBER, STEEL = 'mason_ballast', 'mason_snow', 'mason_timber', 'mason_steel'
ICE = (0.62, 0.76, 0.86)
ROCK, RAGGED = np.array((0.80, 0.77, 0.73)), noise(37)
subprocess.run([shutil.which('node'), 'art/props/walls/rocks.mjs', str(hf.RAW / 'rocks.json')], cwd=hf.ROOT, check=True, stdout=subprocess.DEVNULL)
ROCKS = {k: np.array(v).reshape(-1, 3, 12) for k, v in json.loads((hf.RAW / 'rocks.json').read_text()).items()}


def soot(x, y):
    """Smoke that rolled out under the crown and up the front for sixty years, and damp at the foot."""
    q = math.exp(-(x / (2.9 + 0.35 * max(0.0, y - 6.6))) ** 2) * math.exp(-max(0.0, y - 7.4) / 3.2) * min(1.0, max(0.0, (y - 2.6) / 2.8))
    return (1 - 0.86 * q) * (1 - 0.35 * math.exp(-max(y, 0) / 0.7))


def half_profile(n):
    """Right half of the opening from the crown to the foot."""
    return [(math.sin(math.pi / 2 * i / n) * R, SPRING + math.cos(math.pi / 2 * i / n) * RISE) for i in range(n + 1)] + [(R - 0.05, 1.5), (R - 0.15, FOOT)]


def mirrored(s):
    return s.move(np.diag([-1.0, 1.0, 1.0]))


def skirt(P, y, sheet=SNOW, tone=0.9):
    """Closes a sheet P[along x][towards -z] down to y all round."""
    ring, out = [c[0] for c in P] + P[-1][1:] + [c[-1] for c in P[-2::-1]] + P[0][-2:0:-1], []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        if math.hypot(q[0] - p[0], q[2] - p[2]) > 1e-4:
            out.append(quad((p[0], min(y, p[1]), p[2]), (q[0], min(y, q[1]), q[2]), q, p, sheet, (p[0] - p[2], 0), colour=tone))
    return total(out)


def icicles(line, seed, most):
    g, out, x = np.random.default_rng(seed), [], line[0][0]
    while x < line[1][0]:
        long, r = 0.10 + most * g.uniform() ** 2.6, 0
        r = 0.018 + long * 0.045
        y, z = line[0][1], line[0][2]
        c = [(x + r * math.cos(a), y, z + r * math.sin(a)) for a in (0.5, 2.6, 4.7)]
        tip = (x + g.normal(0, 0.01), y - long, z)
        out += [quad(c[(i + 1) % 3], c[i], tip, tip, SNOW, (x, 0), colour=ICE) for i in range(3)]
        x += g.uniform(0.10, 0.42)
    return total(out)


def stroke(pts, w, z, tone, shut=False):
    """Line of width w chiselled into a plate that faces +z."""
    p = [np.array(q, float) for q in pts]
    out = []
    for i in range(len(p) - (0 if shut else 1)):
        a, b = p[i], p[(i + 1) % len(p)]
        t = (b - a) / np.linalg.norm(b - a)
        n = np.array([-t[1], t[0]]) * w / 2
        a, b = a - t * w * 0.3, b + t * w * 0.3
        out.append(quad(*((*q, z) for q in (a - n, b - n, b + n, a + n)), 'mason_concrete', colour=tone))
    return total(out)


def figures(x, y, h, z):
    """1898."""
    loop = lambda cx, cy, rx, ry: [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 11)[:-1]]
    out, dark, w, u = [], 0.07, h * 0.13, h * 0.72
    for i, c in enumerate('1898'):
        cx = x + (i - 1.5) * u
        if c == '1':
            out += [stroke([(cx, y - h / 2), (cx, y + h / 2)], w, z, dark), stroke([(cx - h * 0.17, y + h * 0.30), (cx, y + h / 2)], w, z, dark), stroke([(cx - h * 0.16, y - h / 2), (cx + h * 0.16, y - h / 2)], w * 0.8, z, dark)]
        elif c == '8':
            out += [stroke(loop(cx, y + h * 0.25, h * 0.19, h * 0.22), w, z, dark, True), stroke(loop(cx, y - h * 0.23, h * 0.23, h * 0.25), w, z, dark, True)]
        else:
            out += [stroke(loop(cx, y + h * 0.20, h * 0.22, h * 0.27), w, z, dark, True), stroke([(cx + h * 0.22, y + h * 0.20), (cx + h * 0.20, y - h * 0.15), (cx + h * 0.05, y - h * 0.42), (cx - h * 0.16, y - h * 0.48)], w, z, dark)]
    return total(out)


def face(tris, tone=1.0, z=0.0):
    return lay(tris, 1, z, A, (1, 0.35, 0.10), lambda x, y, s: GRANITE * tone * soot(x, y))


def cells(x, y):
    return [t for a, b in zip(x, x[1:]) for c, d in zip(y, y[1:]) for t in (((a, c), (b, c), (b, d)), ((a, c), (b, d), (a, d)))]


def crown(step):
    out = [face(cells(np.linspace(-W, W, (15, 9, 3)[step]), (SEAM, 7.6, 8.4, EAVE) if step < 2 else (SEAM, EAVE)))]
    out += [bar(-W, W, SEAM, EAVE, -DEEP, 0, GRANITE * 0.85, u=(0.3, 0), skip='ZyY')]
    for y0, y1, z in ((EAVE, EAVE + 0.32, 0.30),):
        m = (11, 1, 1)[step]
        for i in range(m):
            a, b = -W - 0.2 + (2 * W + 0.4) * i / m, -W - 0.2 + (2 * W + 0.4) * (i + 1) / m
            d = 0.004 if m > 1 else 0
            out.append(bar(a + d, b - d, y0, y1, -DEEP, z, GRANITE * (1.02 + 0.05 * (i % 3 - 1)), u=(i * 0.9, 0.02)))
    out.append(bar(-W, W, EAVE + 0.32, RAIL, -0.62, -0.02, GRANITE * 0.97, u=(0.5, 0.45), skip='yY'))
    m = (9, 1, 1)[step]
    for i in range(m):
        a, b = -W - 0.08 + (2 * W + 0.16) * i / m, -W - 0.08 + (2 * W + 0.16) * (i + 1) / m
        d = 0.005 if m > 1 else 0
        out.append(bar(a + d, b - d, RAIL, RAIL + 0.18, -0.72, 0.08, GRANITE * (1.0 + 0.09 * ((i * 5) % 3 - 1)), u=(i * 0.8, 0.5)))
    if step < 2:
        for s in (1, -1):
            x = s * (W - 1.1)
            out += [bar(x - 0.62, x + 0.62, EAVE + 0.32, RAIL + 0.30, -0.82, 0.18, GRANITE * 1.03, u=(x, 0), skip='y'), bar(x - 0.72, x + 0.72, RAIL + 0.30, RAIL + 0.50, -0.92, 0.28, GRANITE, u=(x, 0.1))]
        ring = voussoirs(curve(R, RISE, SPRING, (23, 11)[step]), R, RISE, SPRING, 0.0, 0.86, 0.16, 1, GRANITE)
        out.append(ring.paint(lambda p, n: np.array([[min(1.0, 0.10 + 1.02 * soot(q[0], q[1]))] * 3 for q in p])))
    if step == 0:
        for i in range(17):
            x = -W + 0.5 + i * (2 * W - 1.0) / 16
            out.append(bar(x - 0.15, x + 0.15, EAVE - 0.34, EAVE, -0.01, 0.20, GRANITE * 0.95 * soot(x, EAVE), u=(x, 0.05), skip='Yz'))
        out += [bar(-1.45, 1.45, 7.72, 8.66, 0.0, 0.09, GRANITE * 0.50, u=(0.2, 0.9), skip='z'), bar(-1.32, 1.32, 7.83, 8.55, 0.0, 0.12, (0.42, 0.41, 0.39), 'mason_concrete', u=(0.4, 0.2), skip='z'), figures(0, 8.19, 0.46, 0.124)]
        out.append(icicles([(-W - 0.1, EAVE, 0.26), (W + 0.1, EAVE, 0.26)], 5, 1.15))
        out.append(icicles([(-1.6, SPRING + RISE - 0.42, 0.10), (-0.6, 0, 0)], 6, 0.5))
    n = (22, 8, 2)[step]
    out.append(drift(-W - 0.05, W + 0.05, -0.32, 0.36, RAIL + 0.18, 0.20, 7, n))
    if step < 2:
        out.append(drift(-W - 0.1, W + 0.1, 0.12, 0.16, EAVE + 0.32, 0.10, 8, n))
    f = noise(12)
    zs = (-0.62, -1.6, -3.0, -5.0, -7.5) if step < 2 else (-0.62, -7.5)
    side = lambda x: max(0.0, abs(x) - W - 0.1)
    P = [[(x, 9.75 + 0.42 * (-0.62 - z) + (0.30 * f(x * 0.5 + z * 0.4) if z < -1 else 0) - 0.05 * abs(x) - 0.75 * side(x), min(z, -2.15) if side(x) else z) for z in zs] for x in np.concatenate([[-W - 4, -W - 2, -W - 0.2], np.linspace(-W, W, n + 1), [W + 0.2, W + 2, W + 4]])]
    out += [grid(P, SNOW, lambda i, j: (P[i][j][0], -P[i][j][2]), 0.96), skirt(P, SEAM), quad((-W, SEAM, -DEEP), (W, SEAM, -DEEP), (W, SEAM, 0), (-W, SEAM, 0), A, colour=0.1)]
    return total(out)


def pier(step):
    """The one at +x, with its half of the wall over the arch."""
    n = (12, 6, 3)[step]
    pts = half_profile(n)
    top = pts[:n + 1]
    out = [face(strip(top, [(p[0], SEAM) for p in top]))]
    out.append(face([((R - 0.15, FOOT), (R, FOOT), (R, 1.5)), ((R - 0.15, FOOT), (R, 1.5), (R - 0.05, 1.5)), ((R - 0.05, 1.5), (R, 1.5), (R, SPRING))]))
    out.append(face(cells((R, 4.6, W), (FOOT, 0.5, 1.6, 3.4, SEAM) if step < 2 else (FOOT, 1.0, SEAM))))
    out += [quad((W, FOOT, 0), (W, FOOT, -DEEP), (W, SEAM, -DEEP), (W, SEAM, 0), A, (0.3, 0), colour=GRANITE * 0.8), quad((W, FOOT, -DEEP), (R + 0.02, FOOT, -DEEP), (R + 0.02, SEAM, -DEEP), (W, SEAM, -DEEP), A, colour=GRANITE * 0.4)]
    e = 0.02
    edge = [(p[0] + e, p[1] + e) for p in pts]
    out += [quad((*b, 0), (*a, 0), (*a, -DEEP), (*b, -DEEP), A, colour=GRANITE * 0.6) for a, b in zip(edge, edge[1:])]
    out += [quad((*b, -DEEP), (*a, -DEEP), (a[0], SEAM, -DEEP), (b[0], SEAM, -DEEP), A, colour=GRANITE * 0.4) for a, b in zip(edge[:n], edge[1:n + 1])]
    out.append(quad((0, SEAM, 0), (W, SEAM, 0), (W, SEAM, -DEEP), (0, SEAM, -DEEP), A, colour=0.1))
    if step == 2:
        return total(out)
    x0, x1 = W - 1.9, W - 0.3
    z0, z1 = 0.95, 0.28
    dim = lambda p, q: np.array([[1 - 0.35 * math.exp(-max(a[1], 0) / 0.7)] * 3 for a in p])
    f = [(x0, FOOT), (x1, FOOT), (x1 - 0.08, EAVE - 0.30), (x0 + 0.08, EAVE - 0.30)]
    pil = [quad((*f[0], z0), (*f[1], z0), (*f[2], z1), (*f[3], z1), A, (x0, 0), colour=GRANITE), quad((*f[1], z0), (*f[1], -0.1), (*f[2], -0.1), (*f[2], z1), A, (0.3, 0), colour=GRANITE * 0.95), quad((*f[0], -0.1), (*f[0], z0), (*f[3], z1), (*f[3], -0.1), A, (0.3, 0), colour=GRANITE * 0.95)]
    pil.append(quad((x1 - 0.08, SEAM - 0.3, -0.1), (x0 + 0.08, SEAM - 0.3, -0.1), (*f[3], -0.1), (*f[2], -0.1), A, colour=GRANITE * 0.4))
    out.append(total(pil).paint(dim))
    out.append(bar(R + 0.95, W + 0.05, FOOT, 0.72, -0.1, 0.16, GRANITE * 0.86, u=(0.6, 0), skip='yz').paint(dim))
    if step == 0:
        out.append(bar(x0 - 0.12, x1 + 0.12, FOOT, 0.95, -0.1, 1.10, GRANITE * 0.9, u=(0.2, 0), skip='yz').paint(dim))
        for i in range(6):
            y, l = FOOT + i * 0.6, (0.92, 0.64)[i % 2]
            out.append(bar(R - 0.02 - 0.10 * max(0, 1 - y / 3), R + l, y + 0.004, y + 0.596, -0.1, 0.16, GRANITE * (0.95 + 0.04 * (i % 3)) * soot(R, y + 0.3), u=(i * 1.1, i * 0.45), skip='z'))
        out.append(strew_snow(R + 0.7, W - 1.7, 0.42, 3))
    return total(out)


def strew_snow(x0, x1, high, seed, z0=0.1):
    """Drift against the foot of a wall, running out to both ends."""
    f, n = noise(seed), 14 + 2 * int(x1 - x0)
    end = lambda i: math.sin(math.pi / 2 * min(1.0, 2.6 * min(i, n - i) / n)) ** 1.5
    P = [[(x, h * end(i) * (1 + 0.35 * f(x)) - 0.10 * (1 - end(i)) - 0.03, z0 + (z - 0.1) * (0.35 + 0.65 * end(i)) * (1 + 0.2 * f(x + 5))) for z, h in ((1.75, -0.08), (1.25, high * 0.14), (0.70, high * 0.55), (0.10, high))] for i, x in enumerate(np.linspace(x0, x1, n + 1))]
    return grid(P, SNOW, lambda i, j: (P[i][j][0], j * 0.8), 0.97)


SCREE = np.array((0.92, 0.83, 0.74)) * 0.85


def wing(step, L=11.0, D=0.45):
    """Wing wall at the +x side: from the pier (x = 0) down to its last stone (x = L), front towards +z."""
    top = lambda x: 8.7 + (2.3 - 8.7) * x / L
    k = (11, 4, 1)[step]
    xs = np.linspace(0, L, k + 1)
    f = noise(21)
    shade = lambda x, y, s: GRANITE * (0.96 + 0.05 * f(x)) * (1 - 0.38 * math.exp(-max(y, 0) / 0.8)) * (1 - 0.18 * math.exp(-max(top(x) - y, 0) / 0.5))
    low = [(x, FOOT - 0.4) for x in xs]
    mids = [[(x, FOOT + (top(x) - FOOT) * q) for x in xs] for q in ((0.25, 0.6, 1.0) if step == 0 else (1.0,))]
    tris, a = [], low
    for b in mids:
        tris += strip(a, b)
        a = b
    out = [lay(tris, 1, D, A, (1, 0.6, 0.1), shade), lay(strip(low, mids[-1]), -1, D, A, (1, 0.6, 0.1), lambda x, y, s: GRANITE * 0.5)]
    for x, s in ((0, -1), (L, 1)):
        c = [(x, FOOT - 0.4, -s * -D), (x, FOOT - 0.4, -s * D), (x, top(x), -s * D), (x, top(x), -s * -D)]
        out.append(quad(*c, A, colour=GRANITE * 0.8))
    e, t = D + 0.12, 0.24
    m = (8, 1, 1)[step]
    for i in range(m):
        x0, x1 = L * i / m + (0.006 if m > 1 else 0), L * (i + 1) / m - (0.006 if m > 1 else 0)
        y0, y1, tone = top(x0), top(x1), GRANITE * (1.02 + 0.07 * ((i * 5) % 3 - 1))
        out += [quad((x0, y0, e), (x1, y1, e), (x1, y1 + t, e), (x0, y0 + t, e), A, (i * 0.8, 0.05), colour=tone), quad((x1, y1, -e), (x0, y0, -e), (x0, y0 + t, -e), (x1, y1 + t, -e), A, (i * 0.8, 0.05), colour=tone),
                quad((x0, y0 + t, e), (x1, y1 + t, e), (x1, y1 + t, -e), (x0, y0 + t, -e), A, (i * 0.8, 0.5), colour=tone), quad((x0, y0, -e), (x1, y1, -e), (x1, y1, e), (x0, y0, e), A, (i * 0.8, 0.5), colour=tone * 0.6),
                quad((x1, y1, e), (x1, y1, -e), (x1, y1 + t, -e), (x1, y1 + t, e), A, colour=tone * 0.8), quad((x0, y0, -e), (x0, y0, e), (x0, y0 + t, e), (x0, y0 + t, -e), A, colour=tone * 0.8)]
    if step < 2:
        out += [bar(L - 0.25, L + 0.85, FOOT - 0.4, 2.75, -D - 0.12, D + 0.14, GRANITE, u=(0.4, 0.1), skip='y'), bar(L - 0.35, L + 0.95, 2.75, 2.97, -D - 0.22, D + 0.24, GRANITE * 1.04, u=(0.1, 0.4))]
        n = (12, 5)[step]
        P = [[(x, top(x) + t + (0 if j != 1 else 0.17 * (1 + 0.4 * f(x * 1.7))), z) for j, z in enumerate((e - 0.05, 0.0, -e + 0.05))] for x in np.linspace(0.1, L - 0.3, n + 1)]
        out += [grid(P, SNOW, lambda i, j: (P[i][j][0], j * 0.4), 1.0), drift(L - 0.3, L + 0.9, 0.0, D + 0.12, 2.97, 0.16, 4, 3)]
    g, h = noise(23), noise(27)
    nx, rows = ((26, (0, 0.35, 0.8, 1.3, 1.9, 2.6, 3.4, 4.4)), (9, (0, 1.0, 2.4, 4.4)), (2, (0, 4.4)))[step]
    fall = lambda x, b: 1.0 - 1.05 * max(0.0, (x - L + 0.6 + 0.8 * b) / (2.2 + 0.8 * b)) ** 1.6
    fill = lambda x, b: (top(min(x, L)) - 0.05 + 0.16 * b + 0.13 * b * b) * fall(x, b)
    stony = lambda x, b: fill(x, b) + (0.30 * g(x * 1.5 + b * 0.8) + 0.26 * h(b * 2.1 - x * 0.9)) * min(1.0, 0.25 + b)
    snowy = lambda x, b: fill(x, b) + 0.02 + 0.34 * h(x * 0.55 + b * 0.35 + 9) + 0.12 * g(x * 1.3 - b * 1.1) + 0.24 * math.exp(-b / 0.8)
    for sheet, y, tone, e_ in ((('mason_ballast', stony, SCREE, 0.0), (SNOW, snowy, 1.0, 0.04)) if step < 2 else ((SNOW, snowy, 0.9, 0.0),)):
        B = [[(x, y(x, b), -D - 0.05 - e_ - b * (1 - 0.02 * (e_ > 0))) for b in rows] for x in np.linspace(-0.4 + e_, L + 1.6 - e_, nx + 1)]
        out += [grid(B, sheet, lambda i, j: (B[i][j][0] * 0.45, rows[j] * 0.45), tone), skirt(B, FOOT, sheet)]
    if step == 0:
        e_ = np.random.default_rng(29)
        for _ in range(17):
            x, b, k = e_.uniform(0.6, L), e_.uniform(0.7, 3.8), e_.uniform(1.6, 5.0)
            out.append(part(f'stone{e_.integers(5)}').move(M(Ry(e_.uniform(0, 6)) @ Rx(e_.uniform(-0.4, 0.4)), x, stony(x, b) + 0.02 * k, -D - b, (k, k, k))).paint(0.85))
    if step == 0:
        out.append(strew_snow(0.9, L + 1.2, 0.72, 23, D))
    return total(out)


def sooty(x, y, z, f=noise(35)):
    """A stain of smoke along the crown and damp at the foot. How little daylight gets in is the business of the game."""
    return (1 - 0.42 * math.exp(-(x / 1.3) ** 2) * min(1.0, max(0.0, y - 4.2)) * (0.75 + 0.25 * f(z * 0.9))) * (1 - 0.22 * math.exp(-max(y, 0) / 0.6))


def torn(x, d):
    """How far the rock over the hole in the vault, d metres in, stands behind the lining."""
    q = 1 - ((x - 0.6) / 2.7) ** 2 - ((d - BROKEN) / 3.2) ** 2
    return 0.35 + 1.5 * max(0.0, q) ** 0.6 * (1 + 0.22 * RAGGED(x * 1.9 + d * 1.3))


def vault(step, side):
    """Half of the lining, its half of the bed with it, made at +x. side -1: x is turned round afterwards, so what is not the same on both sides asks for side * x."""
    rows = np.linspace(BROKEN - 3, BROKEN + 3, 9)
    ds = ((0, 0.8, 2.2, 5, 9, 14, 19, *rows, 35, 40, LONG), (0, 2.2, 8, 16, 24, 34, LONG), (0, 10, 24, LONG))[step]
    pts = half_profile((12, 6, 3)[step])
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(pts), axis=0).T))])
    gone = {ds.index(rows[k]) : n for k, n in enumerate((0, 2, 4, 5, 6, 5, 3, 1) if side > 0 else (0, 0, 1, 3, 3, 2, 1, 0))} if step == 0 else {}
    P = np.array([[(x, y, -d) for d in ds] for x, y in pts])
    tone = lambda x, y, z: GRANITE * sooty(x, y, z)
    face = lambda i, j: quad(P[i, j], P[i, j + 1], P[i + 1, j + 1], P[i + 1, j], A)
    s = grid(P, A, lambda i, j: (ds[j], run[i]), tone)
    if gone:
        cell = np.repeat([(i, j) for i in range(len(pts) - 1) for j in range(len(ds) - 1)], 2, 0)
        s = s.keep(np.array([i >= gone.get(j, 0) for i, j in cell]))
    turned = lambda q: Soup(*(getattr(q, c)[:, ::-1] * (-1 if c == 'n' else 1) for c in 'pntcg'), q.s)
    out = [s if s.n[-1, 0, 0] < 0 else turned(s)]
    low = [(0.2, SPRING + RISE)]
    if gone:
        a = [math.pi / 2 * i / 12 for i in range(13)]
        away = lambda i, d, r: np.array((math.sin(a[i]) * (R + r), SPRING + math.cos(a[i]) * (RISE + r), -d))
        for j, n in gone.items():
            for i in range(n):
                edges = [((i, ds[j]), (i + 1, ds[j]))] if gone.get(j - 1, 0) <= i else []
                edges += [((i, ds[j + 1]), (i + 1, ds[j + 1]))] if gone.get(j + 1, 0) <= i else []
                edges += [((i + 1, ds[j]), (i + 1, ds[j + 1]))] if i == n - 1 else []
                mid = away(i, (ds[j] + ds[j + 1]) / 2, 0.2)
                for p, q in edges:
                    u, v = (torn(side * away(*e, 0)[0], e[1]) + 0.12 for e in (p, q))
                    c = [away(*p, 0), away(*q, 0), away(*q, v), away(*p, u)]
                    inner = np.cross(c[1] - c[0], c[3] - c[0]) @ (mid - c[0]) > 0
                    out.append(quad(*(c if inner else (c[1], c[0], c[3], c[2])), A, (p[0] * 0.4, p[1]), colour=GRANITE * 0.95))
        reach = [rows[0] - 0.6, *rows, rows[-1] + 0.6]
        C = [[away(i, d, 0) for d in reach] for i in range(9)]
        C = [[away(i, -c[2], min(torn(side * c[0], -c[2]), (8.5 - c[1]) / max(0.2, math.cos(a[i])))) for c in row] for i, row in enumerate(C)]
        q = grid(C, BALLAST, lambda i, j: (i * 0.25, j * 0.33), lambda x, y, z: ROCK * (0.9 + 0.12 * RAGGED(x * side * 2 + z)))
        out.append(q if q.n[0, 0, 1] < 0 else turned(q))
        low += [(d, C[0][j][1]) for j, d in enumerate(reach)]
        for j, (d, e) in enumerate(zip(reach, reach[1:])):
            if not gone.get(ds.index(d) if d in ds else -1, 0):
                out.append(quad((0, SPRING + RISE, -e), (0, SPRING + RISE, -d), (0, C[0][j][1], -d), (0, C[0][j + 1][1], -e), A, (0, 0.3), colour=GRANITE * 0.95))
        low += [(reach[-1], SPRING + RISE), (LONG, SPRING + RISE)]
        low.insert(1, (reach[0], SPRING + RISE))
    else:
        low.append((LONG, SPRING + RISE))
    out += [quad((0, y1, -d1), (0, y0, -d0), (0, 8.7, -d0), (0, 8.7, -d1), A, colour=0.05) for (d0, y0), (d1, y1) in zip(low, low[1:]) if d1 > d0]
    f = noise(31)
    xs = (0.0, 0.75, 1.5, 1.95, 2.6, 3.32) if step == 0 else (0.0, 1.5, 1.95, 3.32)
    bed = lambda x: 0.105 if x <= 1.5 else 0.01
    B = [[(x, bed(x) + (0.02 * f(x * 3 + d) if step == 0 else 0), -d) for x in xs] for d in ds]
    b = grid(B, BALLAST, lambda i, j: (B[i][j][0], ds[i]), lambda x, y, z: np.array((0.86, 0.87, 0.89)))
    out.append(b if b.n[0, 0, 1] > 0 else turned(b))
    o, h = R + 1.3, 8.7
    out += [quad((o, FOOT, -0.2), (o, FOOT, -LONG), (o, h, -LONG), (o, h, -0.2), A, colour=0.05), quad((0, h, -0.2), (o, h, -0.2), (o, h, -LONG), (0, h, -LONG), A, colour=0.05),
            quad((o, FOOT, -LONG), (0, FOOT, -LONG), (0, h, -LONG), (o, h, -LONG), A, colour=0.05), quad((0, FOOT, -LONG + 0.1), (o - 0.1, FOOT, -LONG + 0.1), (o - 0.1, h - 0.1, -LONG + 0.1), (0, h - 0.1, -LONG + 0.1), A, colour=GRANITE * 0.8),
            quad((o - 0.1, FOOT, -LONG), (o - 0.1, FOOT, -0.3), (o - 0.1, h - 0.1, -0.3), (o - 0.1, h - 0.1, -LONG), A, colour=0.05), quad((o, h - 0.1, -0.3), (0, h - 0.1, -0.3), (0, h - 0.1, -LONG), (o, h - 0.1, -LONG), A, colour=0.05)]
    rim = [(min(o, p[0] * o / R), h) if i <= len(pts) - 3 else (o, p[1]) for i, p in enumerate(pts)]
    out += [quad((*b, -0.2), (*c, -0.2), (*d, -0.2), (*a, -0.2), A, colour=0.05) for a, b, d, c in zip(pts, pts[1:], rim, rim[1:])]
    if step == 0:
        g = noise(33)
        S = [[(3.32 - w * (3.32 - x), -0.06 + h_ * w * 0.62 * (1 + 0.3 * g(d + x)), -d) for x, h_ in ((1.9, 0.0), (2.4, 0.22), (2.85, 0.6), (3.32, 1.0))] + [(3.34 + 0.9 * w * min(1.0, max(0.0, -d / 0.4)), -0.08, -d)] for d, w in [(d, 0.74 * (math.sqrt(1 - (d / 2) ** 2) if d < 0 else math.exp(-(d / 4) ** 2))) for d in np.concatenate([-1.98 * np.cos(np.linspace(0, math.pi / 2, 8)), np.linspace(0.5, 5.6, 8)])]]
        q = grid(S, SNOW, lambda i, j: (S[i][j][0], i * 1.2), 1.0)
        out.append(q if q.n[0, 0, 1] > 0 else turned(q))
    return total(out)


def beam(pts, w, h, sheet, tone):
    """Bar of box section through the points."""
    out = []
    for p, q in zip(np.array(pts, float), np.array(pts[1:], float)):
        d = q - p
        l = np.linalg.norm(d)
        x = np.cross((0, 1, 0), d / l)
        x /= np.linalg.norm(x)
        out.append(wl.box(-w / 2, w / 2, -h / 2, h / 2, -0.02, l + 0.02, sheet, (0, p[2]), '', tone, long=2).move(M(np.stack([x, np.cross(d / l, x), d / l], 1), *p)))
    return total(out)


def track(step):
    out, wood, iron = [], np.array((0.42, 0.36, 0.30)), np.array((0.62, 0.56, 0.52))
    if step < 2:
        z = -0.25
        while z > -HEAP - 1.2:
            out.append(wl.box(-1.25, 1.25, -0.04, 0.14, z - 0.12, z + 0.12, TIMBER, (z * 0.37, 0.0), 'y', wood))
            z -= SLEEPER * (1 if step == 0 else 2)
        out.append(wl.box(-1.25, 1.25, -0.09, 0.09, -0.12, 0.12, TIMBER, (0.3, 0.0), '', wood).move(M(Ry(0.5) @ Rz(0.62), -1.2, 1.15, -HEAP - 2.0)))
    out.append(wl.box(-GAUGE - 0.036, -GAUGE + 0.036, 0.13, 0.30, -HEAP - 3, 0, STEEL, (0, 0), 'yz', iron, long=2))
    out.append(wl.box(GAUGE - 0.036, GAUGE + 0.036, 0.13, 0.30, -HEAP + 1.2, 0, STEEL, (0, 0), 'y', iron, long=2))
    if step < 2:
        out.append(beam([(GAUGE, 0.215, 1.2 - HEAP), (0.78, 0.29, 0.4 - HEAP), (0.93, 0.62, -0.5 - HEAP), (1.22, 1.20, -1.4 - HEAP), (1.62, 1.98, -2.2 - HEAP), (1.98, 2.72, -2.8 - HEAP)], 0.072, 0.17, STEEL, iron))
    return total(out)


ACROSS = (-3.35, -2.5, -0.85, 0.85, 2.5, 3.35)
CREST, BACK = HEAP + 6.6, HEAP + 13.6


def peak(x):
    """Crest of the rockfall: off the middle, and well below the vault everywhere."""
    return float(np.interp(x, ACROSS, (1.55, 2.5, 3.9, 4.35, 3.2, 2.1)))


def foot(x):
    return HEAP + float(np.interp(x, ACROSS, (1.5, 0.9, 0.3, 0.0, 0.7, 1.3)))


def heap(x, d):
    """Height of the rockfall d metres behind the mouth."""
    if d <= foot(x):
        return max(-0.3, (d - foot(x)) * 0.9 + 0.1)
    if d < CREST:
        return 0.1 + (peak(x) - 0.1) * ((d - foot(x)) / (CREST - foot(x))) ** 1.08
    return peak(x) * max(0.0, (BACK - d) / (BACK - CREST)) ** 0.9 - 0.02


def boulders():
    """Place, size and kind of everything in the rockfall, biggest first, packed without sinking into each other."""
    g, out = np.random.default_rng(53), []
    for n, small, big, sunk, tries in ((9, 0.75, 1.15, -0.05, 1500), (42, 0.34, 0.62, 0.22, 3000), (95, 0.13, 0.28, 0.35, 5000)):
        put = 0
        for _ in range(tries):
            if put == n:
                break
            r, x = g.uniform(small, big), g.uniform(-R + 0.1, R - 0.1)
            d = g.uniform(foot(x) + 0.7 * r, CREST + (1.2 if big > 0.3 else 0.5))
            p = np.array((x, heap(x, d) + sunk * r, -d))
            if abs(x) + r > R - 0.02 and p[1] + r > SPRING - 0.6 or abs(x) + 0.7 * r > R:
                continue
            if all(np.linalg.norm(p - q[0]) > 0.8 * (r + q[1]) for q in out):
                out.append((p, r, g.uniform() < (0.0 if big > 1 else 0.3 if big > 0.3 else 0.12), g.uniform(0, 6.28, 3), g.uniform(0.74, 1.0), int(g.integers(5))))
                put += 1
    for _ in range(22):
        r, x, d = g.uniform(0.05, 0.17), g.normal(0.3, 1.3), HEAP - 9 * g.uniform() ** 1.8
        if abs(x) < 2.7:
            out.append((np.array((x, (0.12 if abs(x) < 1.6 else 0.03) + 0.45 * r, -d)), r, g.uniform() < 0.25, g.uniform(0, 6.28, 3), g.uniform(0.74, 1.0), int(g.integers(5))))
    return out


def stone(step, r, hewn, turn, tone, kind):
    """Big ones are the rocks of the landscape, the picture of the small ones is too coarse for them."""
    if hewn:
        return wl.box(-r * 0.95, r * 0.95, -r * 0.52, r * 0.52, -r * 0.6, r * 0.6, A, (turn[0], turn[1]), '', GRANITE * tone)
    k = r / 0.135
    if r < 0.4:
        return part(f'stone{kind}').move(M(np.eye(3), 0, 0, 0, (k * (0.85 + 0.3 * (turn[0] % 1)), k * (1.25 + 0.5 * (turn[1] % 1)), k))).paint(np.array((0.92, 0.93, 0.97)) * tone)
    k, tris = r * (0.9 + 0.2 * (turn[0] % 1)), ROCKS[f'v{kind}_lod{1 if step == 0 else 2}']
    return Soup(tris[..., :3] - (0, 0.75, 0), tris[..., 3:6], tris[..., 6:8], np.ones(tris.shape[:2] + (3,)) * np.array((0.84, 0.91, 0.97)) * tone, tris[..., 8:], 'rock').move(M(np.eye(3), 0, 0, 0, k))


def lining():
    """A piece of the vault that came down in one: stones of three courses that still hold together."""
    out = []
    for k, n in ((-1, 3), (0, 2), (1, 1)):
        for j in range(n):
            out.append(wl.box(-0.42, 0.42, -0.24, 0.24, -0.34, 0.34, A, (j * 0.7, k * 0.5), '', GRANITE * (0.9 + 0.05 * (j - k))).at(0, 3.0, 0.69 * j + 0.2 * (k & 1)).move(M(Rz(-k * 0.285))))
    return total(out).at(0, -3.0, -0.5)


"""Pieces of the rockfall: across from, to; along from, to, and by how much the box is higher than half of it needs to be, so that no two boxes are of one size."""
COLS = (-3.35, -1.675, 0.0, 1.675, 3.35)
CELLS = [(a, b, k) for k in (0, 1) for a, b in zip(COLS, COLS[1:])] + [(-3.35, 0.0, 2), (0.0, 3.35, 2)]


def cell(i):
    """Half extents, place and rise along z of the box of a piece: its upper side is the slope of the stones, its underside deep in the floor."""
    a, b, k = CELLS[i]
    x = (a + b) / 2
    mid = HEAP + 3.3
    d0, d1 = ((HEAP + float(np.interp(x, ACROSS, (1.2, 0.8, 0.3, 0.2, 0.6, 1.0))), mid), (mid, CREST), (CREST, BACK - 0.6))[k]
    y0, y1 = (np.mean([heap(a + (b - a) * q, d) for q in (0.2, 0.5, 0.8)]) + 0.08 for d in (d0, d1))
    hy = 2.3 * 1.05 ** i
    return ((b - a) / 2, hy, (d1 - d0) / 2), (x, (y0 + y1) / 2 - 2 * hy, -(d0 + d1) / 2), -(y1 - y0) / (d1 - d0)


def rockfall(step, i):
    """Boulders, broken stones of the vault and the gravel between them, cut into the pieces of CELLS."""
    f, (a, b, k) = noise(41), CELLS[i]
    lo, hi = ((HEAP - 0.6, HEAP + 3.3), (HEAP + 3.3, CREST), (CREST, BACK))[k]
    xs, us = np.linspace(a, b, (4, 3, 2)[step] if k < 2 else 4), np.linspace(lo, hi, ((8, 7, 4), (4, 4, 3), (3, 2, 2))[step][k])
    P = [[(max(-R - 0.05, min(R + 0.05, x * 1.02)), heap(x, u) + 0.13 * f(x * 1.7 + u * 2.3) * (heap(x, u) > 0.12), -u) for u in us] for x in xs]
    out = [grid(P, BALLAST, lambda i, j: (P[i][j][0] * 0.8, us[j] * 0.8), lambda x, y, z: ROCK * (1 + 0.14 * f(x * 2.1 - z * 1.3))), skirt(P, -0.7, BALLAST, 0.5)]
    for p, r, hewn, turn, tone, kind in boulders():
        if r < (0, 0.3, 0.7)[step] or not (a <= p[0] < b or b == R and p[0] >= R) or not (lo if k else -99) <= -p[2] < hi:
            continue
        lie = (turn / 6.28 - 0.5) * 0.9 if r >= 0.4 and not hewn else turn
        out.append(stone(step, r, hewn, turn, tone, kind).move(M(Ry(turn[0]) @ Rx(lie[1]) @ Rz(lie[2]), *p)))
    if i == 1 and step < 2:
        out.append(lining().move(M(Ry(0.7) @ Rx(-0.5) @ Rz(0.35), -0.95, heap(-0.95, HEAP + 2.4) + 0.28, -HEAP - 2.4)))
    return total(out)


SWAY = math.radians(30)
"""Half extents, middle in the frame of the portal, foot and turn of each prop."""
AT = [(((W - R) / 2, SEAM / 2, DEEP / 2), (s * (W + R) / 2, 0, -DEEP / 2), 0) for s in (1, -1)] + \
     [((5.5, 2.6, 0.45), (s * (W + 5.5 * math.cos(SWAY) + 0.45 * math.sin(SWAY)), 0, 5.5 * math.sin(SWAY) - 0.45 * math.cos(SWAY)), -s * SWAY) for s in (1, -1)] + \
     [((0.65, 3.4, (LONG - DEEP) / 2), (s * (R + 0.65), 0, -(LONG + DEEP) / 2), 0) for s in (1, -1)] + \
     [((W, (RAIL + 0.6 - SEAM) / 2, DEEP / 2), (0, SEAM, -DEEP / 2), 0)] + [(*cell(i)[:2], 0) for i in range(len(CELLS))]


def build():
    out = {}
    for i in range(len(AT)):
        steps = []
        for step in range(3):
            if i in (0, 1):
                s = pier(step) if i == 0 else mirrored(pier(step))
            elif i in (2, 3):
                s = wing(step).at(-5.5)
                s = s if i == 2 else mirrored(s)
            elif i in (4, 5):
                s = vault(step, 1) if i == 4 else mirrored(vault(step, -1)) + track(step)
            elif i == 6:
                s = crown(step)
            else:
                s = rockfall(step, i - 7)
            if i not in (2, 3):
                s = s.at(*(-np.array(AT[i][1])))
            steps.append(s)
        out[f'v{i}'] = tuple(steps)
    return out


if __name__ == '__main__':
    models = build()
    for n, l in models.items():
        print(f'{n:5}', ' / '.join(str(len(s)) for s in l), 'y', round(float(l[0].p[..., 1].min()), 2), round(float(l[0].p[..., 1].max()), 2))
    if '--look' in sys.argv:
        import view
        out = hf.RAW.parent / 'look'
        jobs = []
        for step in (0, 2) if '--steps' in sys.argv else (0,):
            all_ = total([models[f'v{i}'][step].move(M(Ry(AT[i][2]), *AT[i][1])) for i in range(len(AT))])
            for name, eye, to, fov in (('front', (-6, 3.2, 22), (0, 5, 0), 46), ('near', (1.5, 2.2, 9), (0, 4.4, 0), 56), ('side', (-20, 5, 9), (0, 5, 0), 46), ('above', (-9, 20, 18), (0, 4, 0), 46), ('in', (0.8, 2.4, 1), (0, 2.2, -20), 60), ('deep', (-0.9, 2.6, -13), (0.2, 2.4, -24), 60), ('close', (-1.6, 2.2, -17.5), (0.8, 1.9, -23), 66), ('hole', (0.4, 1.6, -18.5), (0.5, 5.6, -26.5), 72)):
                jobs.append((out / f'portal_{name}{step}.jpg', all_, eye, to, {'size': (1300, 740), 'fov': fov, 'ground': (0.62, 0.66, 0.72)}))
        view.draw_all(jobs)
    else:
        wl.finish('railtunnel', models)
    print('size:', json.dumps([[round(h, 3) for h in a[0]] for a in AT]))
    print('at:', json.dumps([[round(h, 3) for h in a[1]] + [round(a[2], 4)] for a in AT]))
    print('slope:', json.dumps([round(cell(i)[2], 3) for i in range(len(CELLS))]))
