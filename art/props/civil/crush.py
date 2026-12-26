"""Models as plain triangles and what a tank does to them. Only numpy, so that it can be tried without Blender."""
import math

import numpy as np


class Arr:
    """Triangles as plain arrays: vertices per corner, so that copies and mirrors are cheap."""

    def __init__(self, p, n, uv, pid):
        self.p, self.n, self.uv, self.pid = p, n, uv, pid

    def pick(self, mask):
        return Arr(self.p[mask], self.n[mask], self.uv[mask], self.pid[mask])

    def at(self, m):
        a = np.array(m)
        r = np.linalg.inv(a[:3, :3]).T
        q = Arr(self.p @ a[:3, :3].T + a[:3, 3], self.n @ r.T, self.uv, self.pid)
        q.n = q.n / np.maximum(np.linalg.norm(q.n, axis=2, keepdims=True), 1e-9)
        if np.linalg.det(a[:3, :3]) < 0:
            q = Arr(q.p[:, ::-1], q.n[:, ::-1], q.uv[:, ::-1], q.pid)
        return q


def cat(arrs):
    return Arr(*(np.concatenate([getattr(a, c) for a in arrs]) for c in ('p', 'n', 'uv', 'pid')))


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def divide(arr, size):
    """Splits long triangles in the middle of their longest edge until none is longer than `size`; shared edges stay shared."""
    for _ in range(14):
        p = arr.p
        l = np.linalg.norm(p - np.roll(p, -1, 1), axis=2)
        i = l.argmax(1)
        big = l.max(1) > size
        if not big.any():
            return arr
        keep = arr.pick(~big)
        a = arr.pick(big)
        i = i[big]
        r = np.arange(len(i))
        nxt, far = (i + 1) % 3, (i + 2) % 3
        out = []
        cols = []
        for v in (a.p, a.n, a.uv):
            A, B, C = v[r, i], v[r, nxt], v[r, far]
            M = (A + B) / 2
            cols.append((np.stack([A, M, C], 1), np.stack([M, B, C], 1)))
        for h in (0, 1):
            out.append(Arr(cols[0][h], cols[1][h], cols[2][h], a.pid))
        arr = cat([keep] + out)
    return arr


def noise(x, y, seed=0, smooth=True):
    """Value noise 0..1 with knots one apart, or its flat facets."""
    t = np.random.default_rng(seed).random((64, 64))
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    f, g = x - i, y - j
    if smooth:
        f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    at = lambda a, b: t[(i + a) & 63, (j + b) & 63]
    return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g


def fold(x, y, seed):
    """Creases: ridges with a sharp back, -1..1 around their middle."""
    c, s = math.cos(seed), math.sin(seed)
    return 1 - 6.4 * np.abs(noise(x * c - y * s, x * s + y * c, seed, False) - .5)


def skyline(p, cell=.10):
    """Height of a model over every place, without its small gaps."""
    lo = p[:, :2].min(0) - 4 * cell
    n = np.ceil((p[:, :2].max(0) - lo) / cell).astype(int) + 5
    z = np.zeros(n)
    i, j = ((p[:, :2] - lo) / cell).astype(int).T
    np.maximum.at(z, (i, j), p[:, 2])
    near = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
    for _ in range(2):
        z = np.max([np.roll(z, q, (0, 1)) for q in near], 0)
    for _ in range(3):
        z = np.mean([np.roll(z, q, (0, 1)) for q in near], 0)

    def at(x, y):
        u, v = np.clip((x - lo[0]) / cell - .5, 0, n[0] - 2), np.clip((y - lo[1]) / cell - .5, 0, n[1] - 2)
        i, j = u.astype(int), v.astype(int)
        f, g = u - i, v - j
        return (z[i, j] * (1 - f) + z[i + 1, j] * f) * (1 - g) + (z[i, j + 1] * (1 - f) + z[i + 1, j + 1] * f) * g
    return at


def press(arr, roles, height, seed=0, floor=.30):
    """Presses a model down to `height(x, y)`. Every step slides layers over each other or squeezes them, so nothing passes through anything: roof stays over seats, seats over floor. `floor` = height of what is driven into the ground."""
    p = arr.p.reshape(-1, 3)
    stiff = np.repeat(roles == 'rigid', 3)
    x, y, z = p.T.copy()
    Z = skyline(p)(x, y)
    F = np.minimum(height(x, y), np.maximum(Z, .05))
    g = np.minimum(floor, Z * .5) + 1e-6
    b = g + (Z - g) * .45 + 1e-6
    zg = np.minimum(.07, F * .3)
    zb = zg + (F - zg) * .74
    w = np.where(z < g, z / g * zg, np.where(z < b, zg + (z - g) / (b - g) * (zb - zg), zb + (z - b) / np.maximum(Z - b, 1e-6) * (F - zb)))
    u = np.clip(w / F, 0, 1)
    s = float(np.clip(p[:, 2].max() / 1.5, .6, 1.7))
    mid, half = (p[:, 0].max() + p[:, 0].min()) / 2, (p[:, 0].max() - p[:, 0].min()) / 2
    lost = np.clip(Z - F, 0, 3) ** .7
    side, end = np.sign(y) * ss(0, .4 * s, np.abs(y)), np.sign(x - mid) * ss(half - .7 * s, half - .1, np.abs(x - mid))
    belly = np.sin(np.pi * np.clip(u, 0, 1) ** .8)
    pleat = np.abs(((u * 1.7 + 1.6 * noise(x * .9 / s, y * .4, seed + 1)) % 1) - .5) * 2
    out = lost * (.05 + .20 * noise(x * 1.2 / s, side * 3 + 9, seed + 2)) * belly + .055 * s * (pleat - .5) * ss(0, .3, u)
    y1 = y * 1.03 + side * out
    x1 = x + end * (lost * (.03 + .10 * noise(y * 1.4 / s, x * .2, seed + 3)) * belly + .04 * s * (pleat - .5))
    soft = np.where(stiff, .35, 1.)
    dent = .30 * fold(x * 1.5 / s, y * 1.5 / s, seed + 4) + .20 * fold(x * 3.4 / s, y * 3.4 / s, seed + 5)
    w = w * (1 + np.clip(dent, -.5, .38) * soft * min(1, 1.1 / s ** 1.4) * ss(.15, .6, u))
    x1 += .07 * s * (noise(y * 1.7 / s, u * 2.2, seed + 6) - .5) * soft
    y1 += .07 * s * (noise(x * 1.7 / s, u * 2.2, seed + 7) - .5) * soft + .04 * s * np.sin(x * .8 / s + seed)
    q = np.c_[x1, y1, np.maximum(w, .004)].reshape(-1, 3, 3)
    n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    l = np.linalg.norm(n, axis=1)
    return Arr(q, np.repeat((n / np.maximum(l, 1e-12)[:, None])[:, None], 3, 1), arr.uv, arr.pid).pick(l > 1e-9)


def fall_flat(arr, seed=0, most=.42):
    """A wheel whose axle broke: it lies on its inner side, leaning on what is above it, its tyre slack."""
    g = np.random.default_rng(seed)
    lo, hi = arr.p.reshape(-1, 3).min(0), arr.p.reshape(-1, 3).max(0)
    mid, size = (lo + hi) / 2, hi - lo
    way = 1 if mid[1] > 0 else -1
    a = math.radians(g.uniform(62, 78))
    while size[2] * math.cos(a) + size[1] * math.sin(a) > most / .85 and a < math.radians(88):
        a += .03
    c, s, t = math.cos(a), way * math.sin(a), math.radians(g.uniform(-20, 20))
    m = np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    out = Arr((arr.p - mid) @ m.T, arr.n @ m.T, arr.uv, arr.pid)
    out.p[..., 2] = (out.p[..., 2] - out.p[..., 2].min()) * .85 + .004
    out.p[..., :2] += (mid[0], mid[1] + way * (size[2] * .16 + max(0, size[2] - .7) * .55))
    return out


def disc(arr, n, sides):
    """Light wheel for the middle and far step: its outer face as a flat polygon with `n` corners, `sides` pieces of tread, front and back first, and an inner face with half the corners."""
    p = arr.p.reshape(-1, 3)
    mid = (p.min(0) + p.max(0)) / 2
    way = 1 if mid[1] > 0 else -1
    q = p - mid
    r, half = np.hypot(q[:, 0], q[:, 2]).max(), np.abs(q[:, 1]).max()
    corner = np.round(np.c_[p * 2e3, arr.uv.reshape(-1, 2) * 8e3]).astype(np.int64)
    _, node = np.unique(corner, axis=0, return_inverse=True)
    node = node.reshape(-1, 3)
    face = np.cross(arr.p[:, 1] - arr.p[:, 0], arr.p[:, 2] - arr.p[:, 0])
    flat = face[:, 1] * way / np.maximum(np.linalg.norm(face, axis=1), 1e-12)
    at = arr.p.mean(1) - mid
    start = np.argmin(np.hypot(at[:, 0], at[:, 2]) + 9 * (flat < .5))
    isle = np.zeros(len(node), bool)
    isle[start] = True
    while True:
        more = np.isin(node, node[isle]).any(1) & (flat > .2)
        if (more == isle).all():
            break
        isle = more | isle
    c, uv = (arr.p[isle] - mid).reshape(-1, 3), arr.uv[isle].reshape(-1, 2)
    rad, ang = np.hypot(c[:, 0], c[:, 2]), np.arctan2(c[:, 2], c[:, 0])
    want = -math.pi / 2 + (np.arange(n) + .5) / n * math.tau
    ok = rad > rad.max() * .97
    pick = [np.flatnonzero(ok)[np.argmin(np.abs(np.angle(np.exp(1j * (ang[ok] - a)))))] for a in want]
    ring = np.c_[np.cos(want) * r, np.full(n, way * half * .85), np.sin(want) * r] + mid
    P, UV = [], []
    for i in range(1, n - 1):
        t = [0, i + 1, i] if way > 0 else [0, i, i + 1]
        P.append(ring[t])
        UV.append(uv[[pick[j] for j in t]])
    rim = np.hypot(at[:, 0], at[:, 2]) + 9 * (np.abs(flat) > .4)
    patch = arr.uv[np.argmin(np.abs(rim - r * .97))]
    back = ring * (1, 0, 1) + (0, mid[1] - way * half * .85, 0)
    edges = sorted(range(n), key=lambda i: -abs(math.cos(want[i] + math.pi / n)) + (.3 if math.sin(want[i]) > .2 else 0))[:sides]
    for i in edges:
        a, b = ring[i], ring[(i + 1) % n]
        c, d = back[(i + 1) % n], back[i]
        for t in ((a, b, c), (a, c, d)):
            P.append(np.array(t if way > 0 else t[::-1]))
            UV.append(patch)
    inner = back[::2]
    for i in range(1, len(inner) - 1):
        P.append(inner[[0, i, i + 1] if way > 0 else [0, i + 1, i]])
        UV.append(patch)
    P, UV = np.array(P), np.array(UV)
    N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    return Arr(P, np.repeat(N[:, None], 3, 1), UV, np.full(len(P), arr.pid[0]))


def heap(arr, stations, colour, tint=None):
    """Far step of something flat: one closed skin over it with four strips along its length, each patch in the most usual `colour` (n, 3) of the triangles that lie on top there. Returns the skin and its tint (n, 3, 3)."""
    lo, hi = arr.p.reshape(-1, 3).min(0), arr.p.reshape(-1, 3).max(0)
    s = max(hi[0] - lo[0], hi[1] - lo[1]) / 220
    w, h = int((hi[0] - lo[0]) / s) + 2, int((hi[1] - lo[1]) / s) + 2
    top, which = np.full((w, h), -1.), np.full((w, h), -1)
    n = np.cross(arr.p[:, 1] - arr.p[:, 0], arr.p[:, 2] - arr.p[:, 0])
    for i in np.flatnonzero(np.abs(n[:, 2]) > 1e-9):
        a, b, c = (arr.p[i] - lo) / s
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)[:2]).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)[:2]).astype(int) + 1
        x, y = np.mgrid[x0:min(x1, w), y0:min(y1, h)]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        z = (a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])) * s
        ok = (u >= 0) & (v >= 0) & (u + v <= 1) & (z > top[x, y])
        top[x[ok], y[ok]], which[x[ok], y[ok]] = z[ok], i
    xs = np.r_[0, np.linspace(.05, .95, stations - 2), 1] * (w - 2)
    reach = (w - 2) / (stations - 1) / 2
    rows = []
    for k_, x in enumerate(xs):
        part = top[max(int(x - reach), 0):int(x + reach) + 2]
        ys = np.flatnonzero((part > .03).mean(0) > .25)
        ys = ys if len(ys) else np.flatnonzero((part >= 0).any(0))
        at = ys[0] + np.array([0, .16, .5, .84, 1]) * (ys[-1] - ys[0])
        end = k_ in (0, stations - 1)
        high = [0 if end or j in (0, 4) else np.percentile(q[q >= 0], 75) if (q := part[:, max(int(y - .1 * len(ys)), 0):int(y + .1 * len(ys)) + 1]).max() >= 0 else 0 for j, y in enumerate(at)]
        rows.append(np.c_[np.full(5, x * s + lo[0]), at * s + lo[1], high])
    rows = np.array(rows)
    P, UV, T = [], [], []
    seen = np.argwhere(which >= 0)
    for i in range(stations - 1):
        for j in range(4):
            q = np.array([rows[i, j], rows[i + 1, j], rows[i + 1, j + 1], rows[i, j + 1]])
            mid = (q.mean(0)[:2] - lo[:2]) / s
            near = seen[(np.abs(seen - mid) <= np.maximum(np.ptp(q[:, :2], axis=0) / s / 2, 1)).all(1)]
            near = near if len(near) else seen[np.argmin(((seen - mid) ** 2).sum(1))][None]
            tone = colour[which[near[:, 0], near[:, 1]]]
            x, y = near[np.argmin(np.abs(tone - np.median(tone, 0)).sum(1))]
            t = which[x, y]
            e, f = arr.p[t, 1] - arr.p[t, 0], arr.p[t, 2] - arr.p[t, 0]
            grid = np.linalg.pinv(np.array([e, f]).T)
            spot = np.array([x * s + lo[0], y * s + lo[1], top[x, y]]) + (q - q.mean(0)) * .12
            part = np.clip((spot - arr.p[t, 0]) @ grid.T, 0, 1)
            uv = arr.uv[t, 0] + part @ np.array([arr.uv[t, 1] - arr.uv[t, 0], arr.uv[t, 2] - arr.uv[t, 0]])
            for c in ((0, 1, 2), (0, 2, 3)):
                P.append(q[list(c)])
                UV.append(uv[list(c)])
                T.append(t)
    P = np.array(P)
    N = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    _, node = np.unique(np.round(P.reshape(-1, 3), 4), axis=0, return_inverse=True)
    node = node.ravel()
    mean = np.stack([np.bincount(node, np.repeat(N[:, k_], 3)) for k_ in range(3)], 1)[node].reshape(-1, 3, 3)
    mean /= np.maximum(np.linalg.norm(mean, axis=2, keepdims=True), 1e-12)
    return Arr(P, mean, np.array(UV), arr.pid[T]), None if tint is None else np.repeat(tint[T].mean(1, keepdims=True), 3, 1)


def knit(p, n, uv, near, slip):
    """One normal and texel for the corners at one place whose normals lie within `near` (cosine) and whose texels lie within `slip`, so that the game keeps one point instead of several."""
    _, node = np.unique(np.round(p.reshape(-1, 3) * 2e3).astype(np.int64), axis=0, return_inverse=True)
    node = node.ravel()
    m, t = n.reshape(-1, 3), uv.reshape(-1, 2)
    N, UV = m.copy(), t.copy()
    order = np.argsort(node, kind='stable')
    for run in np.split(order, np.flatnonzero(np.diff(node[order])) + 1):
        while len(run):
            pack = (m[run] @ m[run[0]] > near) & (np.abs(t[run] - t[run[0]]).max(1) < slip)
            pack[0] = True
            v = m[run[pack]].sum(0)
            N[run[pack]], UV[run[pack]] = v / max(np.linalg.norm(v), 1e-9), t[run[pack]].mean(0)
            run = run[~pack]
    return N.reshape(n.shape), UV.reshape(uv.shape)
