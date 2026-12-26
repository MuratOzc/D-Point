"""Kinds fence (0 rails, 1 wire on posts, 2 pickets), gate, avfence and barricade. python art/props/walls/fence.py [--look]"""
import math
import sys

import numpy as np

import hf
import wl
from wl import M, SPOT, Rx, Ry, Rz, across, box, fit, mound, part, quad, rod, stick, strew, total

FOOT = -0.5
GREY = ['grey0', 'grey1', 'grey2', 'grey3']


def splint(p, d, l, w, h, name, seed, both=True):
    """Beam with torn ends: long pale splinters."""
    g = np.random.default_rng(seed)
    d = np.array(d, float) / np.linalg.norm(d)
    p = np.array(p, float)
    out = [stick(p, d, l, w, h, name, seed, True)]
    u = across(d)
    v = np.cross(d, u)
    lo, k = SPOT['brown0']
    for s, at in ((1, p + d * l), (-1, p)) if both else ((1, p + d * l),):
        tip = at + s * d * g.uniform(0.10, 0.28) + u * g.uniform(-0.3, 0.3) * w + v * g.uniform(-0.5, 0.5) * h
        c = [at + u * w / 2 * a + v * h / 2 * b for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        n = [(u * a + v * b) / math.sqrt(2) for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
        for i in range(4):
            j, l_ = (i, (i + 1) % 4) if s > 0 else ((i + 1) % 4, i)
            q = quad(c[j], c[l_], tip, tip, 'mason_timber', uv=[(0.1, lo + (0.1 + 0.8 * (j % 2)) * k), (0.1, lo + (0.1 + 0.8 * (l_ % 2)) * k), (0.2, lo + 0.5 * k), (0.2, lo + 0.5 * k)], normal=[n[j], n[l_], s * d, s * d])
            q.g[:] = np.append(d, 1)
            out.append(q)
    return total(out)


def post(x, top, w, name, seed, lean=(0, 0), z=0.0):
    """Upright with a top cut askew."""
    g = np.random.default_rng(seed)
    d = np.array([lean[0], 1.0, lean[1]])
    s = stick((x - lean[0] * 0.5, FOOT, z - lean[1] * 0.5), d, (top - FOOT) * np.linalg.norm(d), w, w, name, seed)
    y = s.p[..., 1]
    s.p[..., 1] = np.where(y > top - 0.05, y + 0.3 * (s.p[..., 0] - x) * g.choice([-1, 1]) + 0.2 * (s.p[..., 2] - z), y)
    return s.paint(lambda p, n: np.array([[1 - 0.45 * math.exp(-max(q[1], 0) / 0.18)] * 3 for q in p]))


def plank(a, b, w, h, name, seed, sag=0.0, caps=True):
    """Rail from a to b that sags a little."""
    a, b = np.array(a, float), np.array(b, float)
    if not sag:
        return stick(a, b - a, np.linalg.norm(b - a), w, h, name, seed, caps)
    m = (a + b) / 2 - [0, sag, 0]
    one, two = stick(a, m - a, np.linalg.norm(m - a), w, h, name, seed, caps), stick(b, m - b, np.linalg.norm(m - b), w, h, name, seed + 1, caps)
    return one + two


def flat(x0, x1, y0, y1, z, name, tone=1.0):
    """Thin board that shows only its two faces."""
    lo, k = SPOT[name]
    long = x1 - x0 > y1 - y0
    out = []
    for s in (1, -1):
        c = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)] if s > 0 else [(x1, y0), (x0, y0), (x0, y1), (x1, y1)]
        uv = [((q[0] if long else q[1]) / 2.5 + 0.3, lo + k * (0.08 + 0.84 * ((q[1] - y0) / (y1 - y0) if long else (q[0] - x0) / (x1 - x0)))) for q in c]
        out.append(quad(*((x, y, z + s * 0.004) for x, y in c), 'mason_timber', uv=uv, along=(1, 0, 0) if long else (0, 1, 0), colour=tone, normal=(0, 0, s)))
    return total(out)


X = (-3.0, -1.0, 1.0, 3.0)


def posts(seed, top, w, name, few=False):
    g = np.random.default_rng(seed)
    out = []
    for i, x in enumerate(X):
        last = i == 3
        lean = (0, 0) if i in (0, 3) else (g.normal(0, 0.03), g.normal(0, 0.04))
        out.append(post(x, top + (0 if i in (0, 3) else g.uniform(-0.05, 0.07)) - 0.04 * last, w * (0.92 if last else 1), name, seed + i, lean))
    return total(out)


def rails(seed):
    g = np.random.default_rng(seed)
    near, mid = [posts(seed, 1.28, 0.125, 'beam0')], [posts(seed, 1.28, 0.125, 'beam0')]
    far = [flat(x - 0.06, x + 0.06, FOOT, 1.27, 0, 'beam0') for x in X[:3]]
    lost = int(g.integers(9)) if seed % 3 else -1
    for r in range(3):
        y = 0.33 + 0.40 * r
        for i in range(3):
            a, b = X[i] - 0.09, X[i + 1] + 0.09
            ya, yb = y + (g.normal(0, 0.025) if i else 0), y + (g.normal(0, 0.025) if i < 2 else 0)
            w, name = 0.115 + g.uniform(-0.012, 0.02), GREY[g.integers(4)]
            z = 0.083 + 0.004 * (i % 2)
            if r * 3 + i == lost:
                e = (a, ya, z), (b - 0.25, 0.04, z + 0.12)
                near.append(plank(*e, 0.045, w, name, seed + r * 7 + i, 0.02))
                mid.append(plank(*e, 0.045, w, name, seed))
                continue
            near.append(plank((a, ya, z), (b, yb, z), 0.045, w, name, seed + r * 7 + i, g.uniform(0.0, 0.03) if g.random() < 0.7 else 0.0))
            mid.append(stick((a, ya, z), (b - a, yb - ya, 0), b - a, 0.045, w, name, seed + r * 7 + i).keep(np.arange(10) < 8))
        far.append(flat(-3.0, 3.0, y - 0.06, y + 0.06, 0.07, 'grey1'))
    return total(near), total(mid), total(far)


def wire(seed):
    g = np.random.default_rng(seed)
    near, mid = [posts(seed, 1.24, 0.105, 'beam1')], [posts(seed, 1.24, 0.105, 'beam1')]
    far = [flat(x - 0.055, x + 0.055, FOOT, 1.22, 0, 'beam1') for x in X[:3]] + [flat(-3, 3, y - 0.012, y + 0.012, 0.055, 'steel', 0.6) for y in (0.55, 0.85, 1.12)]
    for r in range(4):
        y = 0.27 + r * 0.285
        for i in range(3):
            sag = 0.012 + 0.03 * g.random() + (0.16 if (i + r + seed) % 7 == 0 else 0)
            a, b, m = np.array([X[i], y, 0.058]), np.array([X[i + 1], y, 0.058]), np.array([(X[i] + X[i + 1]) / 2, y - sag, 0.058 + g.normal(0, 0.015)])
            near += [rod(a, m, 0.0065).paint(0.7), rod(m, b, 0.0065).paint(0.7)]
            for k in range(3):
                q = a + (m - a) * (0.2 + 0.33 * k) if g.random() < 0.5 else m + (b - m) * (0.1 + 0.33 * k)
                near.append(rod(q - [0.012, 0.03, 0.01], q + [0.012, 0.03, 0.01], 0.004).paint(0.6))
        mid.append(flat(-3, 3, y - 0.017, y - 0.003, 0.058, 'steel', 0.65))
    return fit(near[0], near[1:], 400), total(mid), total(far)


def pickets(seed):
    g = np.random.default_rng(seed)
    near, mid = [posts(seed, 1.02, 0.10, 'paint0')], [flat(x - 0.05, x + 0.05, FOOT, 1.02, -0.02, 'paint0') for x in X]
    for y in (0.30, 0.78):
        near.append(stick((-3, y, 0.065), (1, 0, 0), 6, 0.035, 0.085, 'paint1', seed).keep(np.arange(10) < 8))
        mid.append(flat(-3, 3, y - 0.042, y + 0.042, 0.065, 'paint1', 0.9))
    lost = set(g.choice(np.arange(2, 23), 2 if seed % 2 else 1, replace=False).tolist())
    for i in range(25):
        x = -3 + 0.12 + i * 0.24
        if i in lost:
            continue
        a, name, h, z, t, w = g.normal(0, 0.012) + (0.22 if i - 1 in lost and seed % 2 else 0), f'paint{g.integers(2)}', 1.04 + g.uniform(-0.015, 0.015), 0.092, 0.011, 0.055
        lo, k = SPOT[name]
        u0 = g.uniform(0, 1)
        out = [[(-w, 0.09), (w, 0.09), (w, h - 0.07), (-w, h - 0.07)], [(-w, h - 0.07), (w, h - 0.07), (0, h), (0, h)]]
        c = [quad(*((s * q[0], q[1], z + s * t) for q in f), 'mason_timber', uv=[(u0 + q[1] / 2.5, lo + k * (0.5 + q[0] / w * 0.42)) for q in f], along=(0, 1, 0), normal=(0, 0, s)) for f in out for s in (1, -1)]
        side = [quad((s * w, 0.09, z + t * s), (s * w, 0.09, z - t * s), (s * w, h - 0.07, z - t * s), (s * w, h - 0.07, z + t * s), 'mason_timber', uv=[(u0, lo + k * 0.1), (u0, lo + k * 0.2), (u0 + 0.38, lo + k * 0.2), (u0 + 0.38, lo + k * 0.1)], along=(0, 1, 0), colour=0.85) for s in (1, -1)]
        turn = M(Rz(a), x, 0.0, 0.0)
        tone = lambda p, n: np.array([[1 - 0.35 * math.exp(-max(q[1] - 0.05, 0) / 0.12)] * 3 for q in p])
        near.append(total(c + side).move(turn).paint(tone))
        mid.append(total(c[:2]).move(turn).paint(tone))
    far = [flat(-3, 3, y - 0.08, y + 0.08, 0.06, 'paint0', 0.85) for y in (0.26, 0.56, 0.86)] + [flat(x - 0.09, x + 0.09, 0.0, 1.0, 0.05, 'paint1', 0.85) for x in (-2, 0, 2)]
    return total(near), total(mid), total(far)


def broken(seed, look):
    """Posts snapped or pushed over, rails and boards in splinters."""
    g = np.random.default_rng(seed)
    long, w, h, tall = [(GREY, 0.045, 0.115, 'beam0'), (['beam1'], 0.09, 0.09, 'beam1'), (['paint0', 'paint1'], 0.022, 0.11, 'paint0')][look]
    near, mid, far = [], [], []
    for i, x in enumerate(X[:3]):
        a = g.uniform(0, 6.283)
        if i == 1:
            s = splint((x, -0.2, 0), (0.25 * math.cos(a), 1, 0.25 * math.sin(a)), 0.42, 0.115, 0.115, tall, seed + i, False)
        else:
            s = splint((x, 0.02, 0), (math.cos(a), 0.06, math.sin(a)), 1.2, 0.115, 0.115, tall, seed + i, False)
        near.append(s)
        mid.append(s.keep(np.arange(len(s)) < 12))
    n = 9 if look != 1 else 3
    for i in range(n):
        x, z, a, l = (i + 0.5) / n * 5.6 - 2.8, g.uniform(-0.65, 0.65), g.normal(0, 0.7), g.uniform(0.6, 1.5) * (0.7 if look == 2 else 1)
        d = np.array([math.cos(a), g.uniform(0, 0.12), math.sin(a)])
        name = long[g.integers(len(long))]
        s = splint(np.array([x, 0.03 + 0.05 * (i % 3), z]) - d * l / 2 * [1, 0, 1], d, l, h, w, name, seed + 10 + i)
        near.append(s)
        if i % 2 == 0:
            mid.append(s.keep(np.arange(len(s)) < 12))
        if i % 3 == 0:
            far.append(s.keep(np.arange(len(s)) < 6))
    if look == 1:
        for r in range(4):
            q = [np.array([-3 + 1.0 * k, 0.04 + 0.12 * g.random(), g.normal(0, 0.35)]) for k in range(7)]
            near += [rod(a, b, 0.0065).paint(0.7) for a, b in zip(q, q[1:])]
            if r < 2:
                mid += [rod(q[0], q[3], 0.008).paint(0.7), rod(q[3], q[6], 0.008).paint(0.7)]
    return total(near), total(mid), total(far)


def gate(seed, open_):
    """Five bars between two posts, hung on the left one."""
    g = np.random.default_rng(seed)
    near = [post(s * 1.8, 1.42, 0.17, 'beam0', seed + s) for s in (1, -1)]
    mid = list(near)
    far = [flat(s * 1.8 - 0.08, s * 1.8 + 0.08, FOOT, 1.4, 0, 'beam0') for s in (1, -1)]
    leaf, plain, thin = [], [], []
    for i in range(5):
        y = 0.20 + 0.235 * i
        b = stick((0.05, y, 0), (1, g.normal(0, 0.004), 0), 3.28, 0.035, 0.095, GREY[i % 4], seed + i, True)
        leaf.append(b)
        plain.append(b.keep(np.arange(len(b)) < 8))
        if i % 2 == 0:
            thin.append(flat(0.05, 3.33, y - 0.06, y + 0.06, 0, 'grey1'))
    for x in (0.07, 1.66, 3.29):
        b = stick((x, 0.10, 0.035), (0, 1, 0), 1.16, 0.035, 0.10, 'grey2', seed + 9)
        leaf.append(b)
        plain.append(b.keep(np.arange(len(b)) < 8))
    b = stick((0.12, 0.22, -0.035), (3.0, 0.92, 0), 3.14, 0.03, 0.085, 'grey3', seed + 11)
    leaf.append(b)
    plain.append(b.keep(np.arange(len(b)) < 8))
    for y in (0.32, 1.10):
        leaf.append(stick((-0.10, y, 0.062), (1, 0, 0), 0.62, 0.012, 0.05, 'steel', seed))
    turn = M(Ry(0.95 if open_ else 0.03), -1.8 + 0.12, 0, 0)
    return total(near + [s.move(turn) for s in leaf]), total(mid + [s.move(turn) for s in plain]), total(far + [s.move(turn) for s in thin])


def gate_down(seed):
    g = np.random.default_rng(seed)
    near = [splint((1.8, -0.2, 0), (0.1, 1, 0.12), 0.5, 0.16, 0.16, 'beam0', seed, False), splint((-1.8, 0.05, 0), (0.55, 0.03, 0.8), 1.35, 0.16, 0.16, 'beam0', seed + 1, False)]
    mid = [s.keep(np.arange(len(s)) < 12) for s in near]
    far = [near[1].keep(np.arange(len(near[1])) < 6)]
    for i in range(5):
        d = np.array([1, 0.03, g.normal(0, 0.10)])
        l = g.uniform(1.3, 2.9)
        s = splint((-1.5 + g.uniform(0, 0.8), 0.05 + 0.025 * (i % 3), -0.5 + 0.27 * i), d, l, 0.095, 0.035, GREY[i % 4], seed + 3 + i)
        near.append(s)
        mid.append(s.keep(np.arange(len(s)) < 12))
        if i % 2 == 0:
            far.append(s.keep(np.arange(len(s)) < 6))
    for x in (-0.9, 0.7):
        near.append(splint((x, 0.12, -0.6), (0.15, 0.02, 1), 1.15, 0.10, 0.035, 'grey2', seed + 20, True))
    return total(near), total(mid), total(far)


LEAN = 0.32


def avalanche(seed, steel):
    """Rack of heavy bars on two frames that lean downhill (+z); its back struts are sunk in the slope."""
    g = np.random.default_rng(seed)
    H, bar = 3.2, 'steel' if steel else None
    near, mid, far = [], [], []
    for x in (-1.86, 1.86):
        w = 0.17 if steel else 0.2
        a = stick((x, -1.6, -1.6 * LEAN - 0.4), (0, 1, LEAN), 4.8 * math.hypot(1, LEAN), w, w, bar or 'beam0', seed)
        b = stick((x, H * 0.72, H * 0.72 * LEAN - 0.4), (0, -4.7, 1.9 + 0.4 - H * 0.72 * LEAN), 5.0, 0.13, 0.14, bar or 'beam1', seed + 1)
        near += [a, b]
        mid += [a.keep(np.arange(10) < 8), b.keep(np.arange(10) < 8)]
        far += [a.keep((np.arange(10) < 8) & (np.arange(10) // 2 % 2 == 0))]
        for y in (0.6, 1.6, 2.6):
            near.append(box(x - 0.13, x + 0.13, y - 0.05, y + 0.05, y * LEAN - 0.66, y * LEAN - 0.60, 'mason_timber', skip='zxX').paint(0.6))
    n = 9
    for i in range(n):
        y = 0.22 + i * 0.345
        d = np.array([1, g.normal(0, 0.006), g.normal(0, 0.004)])
        r = 0.15 * g.uniform(0.85, 1.1)
        if i == (seed * 3) % n and not steel:
            s = splint((-3.02, y, y * LEAN - 0.56), d, 2.3, 0.11, r, 'beam0', seed + i, False)
            near.append(s)
            mid.append(s.keep(np.arange(len(s)) < 8))
        else:
            s = stick((-3.03, y, y * LEAN - 0.56), d, 6.06, 0.10, r, bar or ('beam0', 'beam1', 'grey0')[i % 3], seed + i, True)
            near.append(s)
            mid.append(s.keep(np.arange(len(s)) < 8))
        if i % 2 == 0 and len(far) < 6:
            s = stick((-3.03, y, y * LEAN - 0.56), d, 6.06, 0.02, r, bar or 'beam0', seed + i)
            far.append(s.keep((np.arange(len(s)) < 8) & (np.arange(len(s)) // 2 % 2 == 0)))
    return total(near), total(mid), total(far)


def avalanche_down(seed, steel):
    g = np.random.default_rng(seed)
    bar = 'steel' if steel else None
    near, mid, far = [], [], []
    for x in (-1.86, 1.86):
        s = splint((x, -0.6, -0.5), (g.normal(0, 0.15), 1, LEAN), 0.95, 0.2, 0.2, bar or 'beam0', seed, False)
        near.append(s)
        mid.append(s.keep(np.arange(len(s)) < 12))
    for i in range(9):
        a, l = g.normal(0, 0.22), g.uniform(1.6, 4.6)
        d = np.array([math.cos(a), g.normal(0, 0.03), math.sin(a)])
        s = splint(np.array([g.uniform(-0.9, 0.9), 0.07 + 0.09 * (i % 3), -0.7 + 0.19 * i]) - d * l / 2, d, l, 0.13, 0.11, bar or ('beam0', 'beam1', 'grey0')[i % 3], seed + i, not steel)
        near.append(s)
        if i < 8:
            mid.append(s.keep(np.arange(len(s)) < 8))
        if i % 3 == 0:
            far.append(s.keep(np.arange(len(s)) < 6))
    return total(near), total(mid), total(far)


def case(x, y, z, w, h, d, yaw, tilt, name, seed):
    """Wooden box: boards run along it."""
    lo, k = SPOT[name]
    b = box(-w / 2, w / 2, 0, h, -d / 2, d / 2, 'mason_timber', skip='y')
    for i in range(0, len(b), 2):
        f = b.p[i:i + 2]
        a = 0 if abs(b.n[i, 0, 0]) < 0.5 else 2
        c = 1 if abs(b.n[i, 0, 1]) < 0.5 else 2
        e = f[..., c] - f[..., c].min()
        b.t[i:i + 2] = np.stack([f[..., a] / 2.5 + seed * 0.31, lo + 0.003 + e / 2.5 * 0.97], -1)
        g = np.zeros(3)
        g[a] = 1
        b.g[i:i + 2] = np.append(g, np.sign(np.cross(b.n[i, 0], g)[c]))
    return b.move(M(Ry(yaw) @ Rz(tilt), x, y, z))


def barricade(seed, look):
    """What a street had to give: boxes, beams, doors, paving stones on a heap of rubble."""
    g = np.random.default_rng(seed)
    heap, top = mound(2.45, 0.95, 0.42, seed, 8, 5, u=(seed * 0.3, seed * 0.7))
    small, _ = mound(2.45, 0.95, 0.42, seed, 5, 3, u=(seed * 0.3, seed * 0.7))
    near, mid, far = [heap], [small], [mound(2.45, 0.95, 0.55, seed, 4, 3, u=(seed * 0.3, seed * 0.7))[0]]
    for i in range(5):
        x = -1.95 + i * 0.98
        c = case(x, 0.16 + 0.05 * (i % 2), g.normal(0, 0.08), g.uniform(0.85, 1.1), g.uniform(0.52, 0.7), g.uniform(0.5, 0.75), g.normal(0, 0.3), g.normal(0, 0.10), ('brown0', 'grey0', 'grey1', 'grey2', 'brown0')[(i + look) % 5], seed + i)
        near.append(c)
        mid.append(c)
        far.append(c)
    for i in range(3):
        c = case(-1.3 + i * 1.25, 0.80, g.normal(0, 0.06), g.uniform(0.7, 0.95), g.uniform(0.4, 0.55), 0.5, g.normal(0, 0.5), g.normal(0, 0.12), ('grey1', 'brown0', 'grey3')[i], seed + 7 + i)
        near.append(c)
        mid.append(c)
        if i != 1:
            far.append(c)
    for i in range(9):
        a, l = g.uniform(-0.5, 0.5) + (math.pi if i % 2 else 0), g.uniform(1.5, 2.6)
        d = np.array([math.cos(a), g.uniform(0.05, 0.5), math.sin(a) + g.normal(0, 0.3)])
        s = splint((-math.cos(a) * 0.9 + g.uniform(-1.3, 1.3), 0.20, 0.45 * g.choice([-1, 1])), d, l, 0.13, 0.15 if i % 3 else 0.05, ('beam0', 'char0', 'grey1', 'beam1')[i % 4], seed + 20 + i)
        near.append(s)
        if i < 5:
            mid.append(s.keep(np.arange(len(s)) < 12))
    door = box(-0.5, 0.5, 0, 2.0, -0.03, 0.03, 'mason_timber', skip='y')
    lo, k = SPOT['paint0']
    door.t[..., 0], door.t[..., 1] = door.p[..., 1] / 2.5, lo + 0.004 + (door.p[..., 0] + 0.5) / 2.5 * 0.22
    door.g[:] = (0, 1, 0, 1)
    if look == 0:
        wheel, r = [], 0.52
        for k_ in range(12):
            a, b = k_ / 12 * 6.283, (k_ + 1) / 12 * 6.283
            p, q = np.array([math.cos(a) * r, math.sin(a) * r, 0]), np.array([math.cos(b) * r, math.sin(b) * r, 0])
            wheel.append(stick(p, q - p, np.linalg.norm(q - p), 0.055, 0.07, 'beam1', k_).keep(np.arange(10) < 8))
            if k_ % 2 == 0:
                wheel.append(stick((0, 0, 0), p, r, 0.035, 0.04, 'grey1', k_).keep(np.arange(10) < 8))
        w = total(wheel).move(M(Ry(0.35) @ Rx(-0.22), -1.35, 0.60, 0.72))
        near += [w, door.move(M(Ry(0.3) @ Rx(-0.42), 1.25, 0.05, 0.95)).paint((0.34, 0.42, 0.36))]
        mid += [w.keep(np.arange(len(w)) % 4 < 2), door.move(M(Ry(0.3) @ Rx(-0.42), 1.25, 0.05, 0.95)).paint((0.34, 0.42, 0.36))]
    else:
        near.append(strew(['lump2', 'stone2', 'lump2', 'stone0', 'brick0'], 18, 2.2, 1.05, top, seed + 40, (0.8, 1.2), sink=0.15, near=0.0))
        near.append(door.move(M(Ry(-0.5) @ Rx(-0.55), -1.1, 0.1, 1.0)).paint((0.42, 0.25, 0.19)))
        mid.append(near[-1])
    return total(near), total(mid), total(far)


def barricade_down(seed, look):
    g = np.random.default_rng(seed)
    heap, top = mound(2.5, 1.0, 0.22, seed, 7, 4, u=(seed * 0.3, seed * 0.7))
    small, _ = mound(2.5, 1.0, 0.22, seed, 4, 3, u=(seed * 0.3, seed * 0.7))
    near, mid, far = [heap], [small], [mound(2.5, 1.0, 0.26, seed, 4, 3)[0]]
    for i in range(16):
        x, z, a, l = g.uniform(-2.1, 2.1), g.uniform(-0.8, 0.8), g.uniform(0, 6.283), g.uniform(0.6, 1.8)
        d = np.array([math.cos(a), g.uniform(0, 0.08), math.sin(a)])
        s = splint(np.array([x, min(0.26, top(x, z) + 0.05 + 0.02 * (i % 3)), z]) - d * l / 2 * [1, 0, 1], d, l, 0.14, 0.03 if i % 3 else 0.10, ('grey0', 'brown0', 'beam0', 'grey2', 'char0', 'paint0')[(i + look) % 6], seed + 10 + i)
        near.append(s)
        if i % 3 == 0:
            mid.append(s.keep(np.arange(len(s)) < 12))
    near.append(strew(['brick0', 'half0', 'stone2', 'clump1'], 10, 2.3, 1.1, top, seed + 40, (0.9, 1.2), sink=0.2, limit=0.33))
    return total(near), total(mid), total(far)


def build(kind):
    out = {}
    if kind == 'fence':
        for i, (look, seed) in enumerate(((0, 1), (0, 2), (0, 3), (1, 4), (1, 5), (1, 6), (2, 7), (2, 8), (2, 9))):
            out[f'v{i}'], out[f'v{i}x'] = (rails, wire, pickets)[look](600 + seed), broken(620 + seed, look)
    elif kind == 'gate':
        for i in range(2):
            out[f'v{i}'], out[f'v{i}x'] = gate(640 + i, i == 1), gate_down(645 + i)
    elif kind == 'avfence':
        for i in range(4):
            out[f'v{i}'], out[f'v{i}x'] = avalanche(660 + i, i >= 2), avalanche_down(670 + i, i >= 2)
    else:
        for i in range(2):
            out[f'v{i}'], out[f'v{i}x'] = barricade(680 + i, i), barricade_down(690 + i, i)
    return out


if __name__ == '__main__':
    jobs = []
    for kind in [a for a in sys.argv[1:] if a[0] != '-'] or ('fence', 'gate', 'avfence', 'barricade'):
        models = build(kind)
        for n, l in models.items():
            print(f'{kind} {n:5}', ' / '.join(str(len(s)) for s in l), 'high', round(float(l[0].p[..., 1].max()), 2))
        if '--look' in sys.argv:
            out, v = hf.RAW.parent / 'look', models
            sets = {'fence': lambda: ([v['v0'][0].at(-6), v['v1'][0], v['v3'][0].at(6), v['v6'][0].at(-3, 0, 2.6), v['v7'][0].at(3, 0, 2.6)], [v['v0x'][0].at(-5), v['v3x'][0].at(1.5), v['v6x'][0].at(8), v['v0'][1].at(-5, 0, -2.5), v['v3'][1].at(1.5, 0, -2.5), v['v6'][1].at(8, 0, -2.5), v['v0'][2].at(-5, 0, -5), v['v3'][2].at(1.5, 0, -5), v['v6'][2].at(8, 0, -5)]),
                    'gate': lambda: ([v['v0'][0].at(-2), v['v1'][0].at(2.2)], [v['v0x'][0].at(-2.2), v['v1x'][1].at(2.2), v['v0'][1].at(-2.2, 0, -2.5), v['v0'][2].at(2.2, 0, -2.5)]),
                    'avfence': lambda: ([v['v0'][0].at(-3.1), v['v2'][0].at(3.1)], [v['v0x'][0].at(-3.5), v['v2x'][0].at(3.5), v['v0'][1].at(-3.5, 0, -4), v['v0'][2].at(3.5, 0, -4)]),
                    'barricade': lambda: ([v['v0'][0].at(-2.7), v['v1'][0].at(2.7)], [v['v0x'][0].at(-2.7), v['v1x'][0].at(2.7), v['v0'][1].at(-2.7, 0, -3), v['v0'][2].at(2.7, 0, -3)])}[kind]()
            big = kind in ('fence', 'avfence')
            jobs += [(out / f'{kind}_a.jpg', total(sets[0]), (-1.5, 2.2, 7.5 if big else 5.4), (0.3, 0.7, 0), {'size': (1100, 550), 'fov': 50}), (out / f'{kind}_b.jpg', total(sets[1]), (0, 4.0, 10 if big else 6.5), (1.0 if kind == 'fence' else 0, 0.2, -0.8), {'size': (1100, 550), 'fov': 50})]
        else:
            wl.finish(kind, models)
    if jobs:
        import view
        view.draw_all(jobs)
