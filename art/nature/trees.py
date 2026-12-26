"""Game trees: skeletons grown by space colonisation, bark tubes and leaf sprays in three levels.
python art/nature/trees.py <scratch dir> [kind ...]   writes public/assets/foliage/<kind>.glb with nodes a_lod0, a_lod1, a_lod2, b_lod0 ...
Trees also get a_stump: the splintered foot that stays when the tree is broken; its node sits at the height of the break.
Metres, z up while building. Vertex colour = sway phase, sway, occlusion. Materials are named after their sheet in public/assets/foliage.
"""
import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))

from treegen import UP, Noise3, Skeleton, frames, norm, spline

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/foliage'
CELLS = {'willow': (4, 1), 'palm': (4, 1)}


class Mesh:
    """Triangles by sheet."""

    def __init__(self):
        self.parts = {}

    def add(self, sheet, V, T, N, uv, col):
        p = self.parts.setdefault(sheet, dict(v=[], t=[], n=[], uv=[], c=[], k=0))
        V = np.asarray(V, float).reshape(-1, 3)
        p['v'].append(V)
        p['t'].append(np.asarray(T, int).reshape(-1, 3) + p['k'])
        p['n'].append(np.asarray(N, float).reshape(-1, 3))
        p['uv'].append(np.asarray(uv, float).reshape(-1, 2))
        p['c'].append(np.broadcast_to(np.asarray(col, float), (len(V), 3)))
        p['k'] += len(V)

    def done(self):
        return {s: {k: np.concatenate(p[k]) for k in ('v', 't', 'n', 'uv', 'c')} for s, p in self.parts.items()}


def tris(m):
    return sum(len(p['t']) for p in m.values())


def tube(m, sheet, P, R, sides, tile, col, cap=None, flare=None, v0=0.0, turn=0.0):
    """col = (n, 3) per ring. Texture runs up the tube, `tile` metres a repeat."""
    T, X, Y = frames(P)
    a = np.arange(sides + 1) / sides
    th = a * 2 * np.pi + turn
    rr = np.repeat(R[:, None], sides + 1, 1)
    if flare is not None:
        rr = rr * flare(P[:, 2][:, None], th[None])
    D = np.cos(th)[None, :, None] * X[:, None] + np.sin(th)[None, :, None] * Y[:, None]
    V = P[:, None] + rr[..., None] * D
    rep = max(1, round(2 * np.pi * R[0] / tile))
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uv = np.stack(np.broadcast_arrays(a[None] * rep, (v0 + d / tile)[:, None]), 2)
    slope = np.gradient(rr.mean(1), np.maximum(d, 1e-6) if len(d) < 2 else d)[:, None, None]
    N = norm(D - T[:, None] * np.clip(slope, -1, 1))
    w = sides + 1
    i, j = np.meshgrid(np.arange(len(P) - 1), np.arange(sides), indexing='ij')
    q = (i * w + j).ravel()
    F = np.concatenate([np.stack([q, q + 1, q + w + 1], 1), np.stack([q, q + w + 1, q + w], 1)])
    m.add(sheet, V, F, N, uv, np.repeat(np.broadcast_to(col, (len(P), 3))[:, None], w, 1).reshape(-1, 3))
    if cap:
        lid(m, P[-1], R[-1], T[-1], sides, turn, col[-1])


def lid(m, P, R, T, sides, turn, col, lift=0.0):
    """Sawn end with rings."""
    _, X, Y = frames(np.array([P, P + T]))
    th = np.arange(sides) / sides * 2 * np.pi + turn
    rim = P + R * (np.cos(th)[:, None] * X[0] + np.sin(th)[:, None] * Y[0])
    uv = np.stack([0.75 + 0.235 * np.cos(th), 0.5 + 0.47 * np.sin(th)], 1)
    m.add('wood', np.concatenate([rim, [P + T * lift]]), [(k, (k + 1) % sides, sides) for k in range(sides)], np.repeat([T], sides + 1, 0), np.concatenate([uv, [[0.75, 0.5]]]), col)


def splinters(m, P, R, rng, col, tall):
    """Torn wood standing on a broken trunk: slivers, tallest on one side."""
    n, lee = 26, rng.uniform(0, 6.283)
    for k in range(n):
        ring = np.sqrt((k + 0.5) / n)
        a = k * 2.39996
        r = R * ring * 0.93
        h = tall * (0.18 + 0.82 * max(0, np.cos(a - lee)) ** 1.5) * rng.uniform(0.45, 1.1) * (0.5 + 0.5 * ring)
        c = np.array([np.cos(a) * r, np.sin(a) * r, 0]) + P
        w = R * rng.uniform(0.16, 0.30)
        q = a + np.pi / 2 + rng.normal(0, 0.35)
        t, o = np.array([np.cos(q), np.sin(q), 0]), np.array([np.cos(a), np.sin(a), 0])
        tip = c + UP * h + o * rng.normal(0.02, 0.05) * h + t * rng.normal(0, 0.08) * h
        base = c - UP * 0.12
        V = np.array([base - t * w, base + t * w, base + t * w * 0.7 + UP * (h * 0.6 + 0.12), base - t * w * 0.5 + UP * (h * 0.45 + 0.12), tip, base - o * w * 0.6])
        F = [(0, 1, 2), (0, 2, 3), (3, 2, 4), (5, 0, 3), (5, 3, 4), (1, 5, 2), (5, 4, 2)]
        u0 = rng.uniform(0.02, 0.36)
        uv = np.array([[0, 0], [0.09, 0], [0.08, 0.5], [0.02, 0.4], [0.05, 0.9], [0.045, 0]]) + [u0, rng.uniform(0, 0.1)]
        N = norm(np.array([o - t * 0.5, o + t * 0.5, o + t * 0.4, o - t * 0.4, o + UP * 0.4, -o]) + UP * 0.35)
        m.add('wood', V, F, N, uv, col)


def rest(m):
    """Everything of one finished mesh, for bounding boxes."""
    return np.concatenate([p['v'] for p in m.values()])


def lobes(rng, centres, radii, count, shell):
    centres, radii = np.asarray(centres, float), np.asarray(radii, float)
    w = radii.prod(1)
    k = rng.choice(len(w), count, p=w / w.sum())
    r = rng.random(count) ** (1 / 3)
    r = r * (1 - shell) + shell * (0.55 + 0.45 * r)
    return centres[k] + norm(rng.normal(size=(count, 3))) * r[:, None] * radii[k]


def stem(rng, top, wob, step=0.22, lean=0.0):
    z = np.arange(-0.4, top, step)
    p, l = rng.uniform(0, 6.28, 4), rng.normal(0, lean, 2)
    t = np.stack([wob * np.sin(z * 0.55 + p[0]) + wob * 0.35 * np.sin(z * 1.4 + p[1]) + l[0] * z, wob * np.sin(z * 0.5 + p[2]) + wob * 0.35 * np.sin(z * 1.6 + p[3]) + l[1] * z, z], 1)
    t[:, :2] -= t[2, :2]
    return t


def crown(rng, S):
    """Round-headed tree: a short trunk, a few limbs, then growth into lumps on an egg-shaped shell."""
    fork, R, C, H = rng.uniform(*S['fork']), S['r'], S['centre'], S['half']
    trunk = stem(rng, fork, S.get('wob', 0.05), lean=S.get('lean', 0.04))
    n, c, r = S.get('lumps', 18), [], []
    gap = rng.choice(n, S.get('gaps', 3), replace=False)
    sx, sy = rng.uniform(0.88, 1.1, 2)
    for i in range(n):
        if i in gap:
            continue
        z = 1 - S.get('span', 1.72) * (i + 0.5) / n
        a = i * 2.39996 + rng.uniform(-0.35, 0.35)
        q, s = np.sqrt(max(0, 1 - z * z)) ** S.get('square', 1), rng.uniform(0.85, 1.12)
        k = 0.36 * R + 0.35
        c.append((np.cos(a) * q * (R - k * 0.6) * s * sx, np.sin(a) * q * (R - k * 0.6) * s * sy, C + z * (H - k * 0.45) * s))
        r.append((rng.uniform(0.8, 1.2) * k, rng.uniform(0.8, 1.2) * k, rng.uniform(0.6, 0.95) * k * S.get('flat', 1)))
    c.append((0, 0, C))
    r.append((R * 0.6, R * 0.6, H * 0.6))
    A = lobes(rng, c, r, S.get('points', 9000), 0.6)
    A = A[A[:, 2] > S.get('floor', fork * 0.95)]
    par, nodes, base = list(np.arange(len(trunk)) - 1), list(trunk), len(trunk) - 1
    a0, k = rng.uniform(0, 6.283), int(rng.integers(*S.get('limbs', (4, 6))))
    for j in range(k):
        a, el = a0 + j * 6.283 / k + rng.uniform(-0.35, 0.35), rng.uniform(*S.get('rise', (0.35, 1.05)))
        d, i = np.array([np.cos(a) * np.cos(el), np.sin(a) * np.cos(el), np.sin(el)]), base - int(rng.integers(0, 4))
        for _ in range(int(rng.integers(*S.get('reach', (9, 15))))):
            d = norm(d + rng.normal(0, 0.13, 3) + [0, 0, 0.03])
            nodes.append(nodes[i] + d * 0.2)
            par.append(i)
            i = len(nodes) - 1
    sk = Skeleton.colonize(rng, A, np.array(nodes), np.array(par), S.get('step', 0.2), S.get('see', 3.4), S.get('kill', 0.36), S.get('trop', (0, 0, 0.02)), 0.42, 0.16, grow_from=len(trunk) - 3)
    return sk.radii(S['trunk'], 0.0045, S.get('power', 2.38)), len(trunk)


def leader(rng, S):
    """One trunk to the top; the crown is a turned profile around it."""
    top = S['top']
    trunk = stem(rng, top, S.get('wob', 0.12), 0.2)
    n, p = S.get('points', 5200), rng.uniform(0, 6.28, 3)
    h = S['from'] + (top + 0.4 - S['from']) * rng.random(n) ** S.get('low', 0.85)
    u = np.clip((h - S['from']) / (top + 0.4 - S['from']), 0, 1)
    a = rng.uniform(0, 6.283, n)
    q = S['profile'](u) * (1 + 0.22 * np.sin(a * 3 + h * 1.7 + p[0]) + 0.15 * np.sin(a * 5 - h * 2.3)) * np.sqrt(rng.uniform(0.02, 1, n))
    k = np.clip((h / 0.2 + 1.7).astype(int), 0, len(trunk) - 1)
    A = np.stack([trunk[k, 0] + np.cos(a) * q, trunk[k, 1] + np.sin(a) * q, h], 1)
    sk = Skeleton.colonize(rng, A, trunk, np.arange(len(trunk)) - 1, 0.16, S.get('see', 1.6), S.get('kill', 0.28), S.get('trop', (0, 0, 0.42)), 0.4, 0.08, grow_from=int((S['from'] - 0.6) / 0.2))
    return slim(sk.radii(S['trunk'], 0.003, S.get('power', 1.95)), len(trunk), top, S['trunk']), len(trunk)


def slim(sk, n, top, r):
    m = np.arange(len(sk.pos)) < n
    z = np.clip(sk.pos[:, 2] / top, 0, 1)
    sk.r[m] = np.maximum(sk.r[m], r * (1 - z[m]) ** 0.85 + 0.007)
    return sk


def scots(rng, S):
    top = 14.6
    trunk = stem(rng, top, 0.2, 0.25)
    c, r = [], []
    for i in range(21):
        t = i / 20
        a = i * 2.39996 + rng.uniform(-0.4, 0.4)
        d = (0.9 + 2.0 * np.sin(np.pi * min(1, 0.22 + t * 0.78)) ** 0.8) * rng.uniform(0.7, 1.15) * (0.35 if t > 0.93 else 1)
        c.append((np.cos(a) * d, np.sin(a) * d, 6.9 + 7.5 * t ** 0.85 + rng.uniform(-0.3, 0.3)))
        r.append((rng.uniform(0.75, 1.25), rng.uniform(0.75, 1.25), rng.uniform(0.32, 0.5)))
    A = lobes(rng, c, r, 3400, 0.3)
    sk = Skeleton.colonize(rng, A, trunk, np.arange(len(trunk)) - 1, 0.17, 2.6, 0.24, (0, 0, 0.1), 0.45, 0.12, grow_from=25)
    return slim(sk.radii(0.235, 0.006, 2.05), len(trunk), top, 0.235), len(trunk)


def whorls(rng, S):
    """Spruce: rings of branches that hang and turn up at the tip."""
    top = S['top']
    trunk = stem(rng, top, 0.05, 0.25)
    pos, par = list(trunk), list(np.arange(len(trunk)) - 1)
    z, a = S['from'], rng.uniform(0, 6)
    while z < top - 0.5:
        u = 1 - z / top
        n = int(rng.integers(5, 8)) if u > 0.12 else 4
        for k in range(n):
            a += 2 * np.pi / n + rng.uniform(-0.3, 0.3)
            L = S['r'] * u ** 0.95 * rng.uniform(0.66, 1.1) + 0.12
            i = int(np.clip(round((z + rng.uniform(-0.12, 0.12) + 0.4) / 0.25), 1, len(trunk) - 1))
            d = np.array([np.cos(a), np.sin(a), 0.35 - 0.55 * u * S.get('droop', 1)])
            m = max(2, int(L / 0.22))
            for j in range(m):
                d = norm(d + [0, 0, 0.075 * (j / m) - 0.02] + rng.normal(0, 0.03, 3))
                pos.append(pos[i] + d * L / m)
                par.append(i)
                i = len(pos) - 1
        a += 0.6
        z += (0.52 if u > 0.4 else 0.40) * rng.uniform(0.85, 1.15)
    sk = Skeleton(pos, par).radii(S['trunk'], 0.005, 1.9)
    m = np.arange(len(sk.pos)) >= len(trunk)
    sk.r[m] = np.minimum(sk.r[m], 0.05)
    return slim(sk, len(trunk), top, S['trunk']), len(trunk)


def thicket(rng, S):
    """Shrub: many stems from one stool into a filled dome."""
    hx, hy, H = S['box']
    pos, par = [np.zeros(3) - [0, 0, 0.15], np.zeros(3)], [-1, 0]
    for k in range(S['stems']):
        a, r = rng.uniform(0, 6.283), rng.uniform(0.02, S.get('stool', 0.16))
        x = (k + 0.5) / S['stems'] * 2 * hx - hx if S.get('row') else np.cos(a) * r
        d, i = norm([np.cos(a) * 0.4, np.sin(a) * 0.4, 1.0]), 1
        pos.append(np.array([x, np.sin(a) * r, 0.0]))
        par.append(1)
        i = len(pos) - 1
        for _ in range(int(H * S.get('bole', 0.25) / 0.1) + 1):
            pos.append(pos[i] + d * 0.1)
            par.append(i)
            i = len(pos) - 1
    n = S.get('points', 1500)
    A = rng.uniform(-1, 1, (n * 3, 3))
    A[:, 2] = A[:, 2] * 0.5 + 0.5
    e = S.get('square', 2.2)
    A = A[(np.abs(A[:, 0]) ** (12 if S.get('row') else e) + np.abs(A[:, 1]) ** e + np.abs(A[:, 2]) ** (e * 1.4) < 1) & (A[:, 2] > S.get('skirt', 0.2))][:n] * [hx, hy, H] * 0.93
    if S.get('ragged'):
        keep = Noise3(rng)(A, 2.2)[:, 0] > -0.45 * (1 - S['ragged'])
        A = A[keep]
    for _ in range(S.get('shoots', 0)):
        a, z = rng.uniform(0, 6.283), rng.uniform(0.86 if S.get('row') else 0.35, 0.97)
        d = np.array([np.cos(a) * (1 - z * z) ** 0.5, np.sin(a) * (1 - z * z) ** 0.5, z])
        A = np.concatenate([A, (d * [hx, hy, H] * np.linspace(0.8, rng.uniform(1.06, 1.26), 7)[:, None]) + [rng.uniform(-0.6, 0.6) * hx if S.get('row') else 0, 0, 0] + rng.normal(0, 0.03, (7, 3))])
    sk = Skeleton.colonize(rng, A, np.array(pos), np.array(par), 0.08, 1.2, 0.13, (0, 0, 0.06), 0.4, 0.18, grow_from=3)
    sk.radii(0.03, 0.003, 2.4)
    sk.r[:2] = 0.002
    sk.r = np.minimum(sk.r, S.get('thick', 0.022))
    return sk, 2


def owners(sk, n_trunk):
    """For every node the limb it hangs on, and the metres of limb between it and the trunk."""
    limb, far = np.zeros(len(sk.pos), int), np.zeros(len(sk.pos))
    for i in range(1, len(sk.pos)):
        p = sk.parent[i]
        if i < n_trunk:
            continue
        limb[i] = limb[p] if limb[p] else i
        far[i] = far[p] + np.linalg.norm(sk.pos[i] - sk.pos[p])
    return limb, far


def fps(P, n, rng):
    """Farthest point order: every first part of it is spread evenly."""
    n = min(n, len(P))
    out, d = [int(rng.integers(len(P)))], np.full(len(P), 1e9)
    for _ in range(n - 1):
        d = np.minimum(d, ((P - P[out[-1]]) ** 2).sum(1))
        out.append(int(d.argmax()))
    return np.array(out)


def light(P, C, r, thick):
    """Share of the sky each point sees through balls of leaves at C."""
    k = np.arange(26) + 0.5
    z, a = 1 - 1.55 * k / 26, k * 2.39996
    D = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
    w = 0.3 + 0.7 * np.clip(D[:, 2], 0, 1)
    out = np.zeros(len(P))
    for s in range(0, len(P), 256):
        q = C[None] - P[s:s + 256, None]
        t = np.einsum('ijk,dk->ijd', q, D)
        off = (q ** 2).sum(2)[..., None] - t * t
        chord = np.sqrt(np.clip(r * r - off, 0, None)) * np.clip(t / r + 1, 0, 2)
        out[s:s + 256] = (np.exp(-thick * chord.sum(1)) * w).sum(1) / w.sum()
    return out


def sprays(sk, S, rng, n_trunk):
    n = len(sk.pos)
    small = np.nonzero(((sk.r < S.get('r_twig', 0.012)) | (sk.kids == 0)) & (np.arange(n) >= n_trunk) & (sk.pos[:, 2] > S.get('skirt_z', 0)))[0]
    small = np.concatenate([small, np.nonzero((sk.kids == 0))[0]])
    order = fps(sk.pos[small] + rng.normal(0, 0.03, (len(small), 3)), S['sprays'][0], rng)
    lead = np.nonzero(sk.pos[:n_trunk, 2] > S.get('leader', 1e9))[0][::-1]
    node = np.concatenate([lead[::2], lead[1::2], small[order]])[:S['sprays'][0]]
    p, c = sk.pos[node], sk.pos[small].mean(0)
    out = norm((p - c) * S.get('oval', [1, 1, 0.8]))
    low = S.get('raise', 0.15) + (np.clip(0.9 - p[:, 2:], 0, 1) if 'box' in S else 0)
    d = norm(sk.dir[node] * S.get('follow', 0.8) + out * S.get('outward', 0.55) + UP * low + rng.normal(0, 0.30, p.shape))
    up = norm(UP * S.get('face', 0.7) + out * 0.35 + rng.normal(0, 0.62, p.shape))
    if S.get('hang'):
        d = norm(norm(out * [1, 1, 0]) * 0.5 + sk.dir[node] * 0.4 + UP * 0.45 + rng.normal(0, 0.24, p.shape))
        up = norm(out * [1, 1, 0] + UP * 0.5 + rng.normal(0, 0.55, p.shape))
    if S.get('upright'):
        up = np.where((rng.random(len(p)) < S['upright'])[:, None], norm(np.cross(d, UP) + rng.normal(0, 0.25, p.shape)), up)
    if S.get('curtain'):
        pick, flat = (rng.random(len(p)) < S['curtain'])[:, None], norm(out * [1, 1, 0])
        d = np.where(pick, norm(np.cross(flat, UP) * rng.uniform(-1, 1, (len(p), 1)) - UP * 0.6 + flat * 0.4), d)
        up = np.where(pick, norm(flat + UP * 0.3 + rng.normal(0, 0.25, p.shape)), up)
    if len(lead):
        d[:len(lead)] = norm(UP * 0.9 + rng.normal(0, 0.45, (len(lead), 3)))
        up[:len(lead)] = norm(np.cross(d[:len(lead)], rng.normal(0, 1, (len(lead), 3))))
    size = rng.uniform(0.68, 1.22, len(p))
    if S.get('taper'):
        size *= np.minimum(1, S['taper'][0] + S['taper'][1] * (1 - p[:, 2] / S['top']))
    return node, p, d, up, size


def leaves(m, S, rng, sk, limb, far, spr, count, bend, crossed, wide):
    sheet, (w, h) = S['leaf'], S['size']
    cw, ch = CELLS.get(sheet, (2, 2))
    node, p, d, up, size = (a[:count] for a in spr)
    grow = (len(spr[0]) / max(1, len(p))) ** S.get('swell', 0.47) * wide
    w, h = w * size * grow, h * size * min(grow, S.get('long', 9))
    ao = S['_ao'][node]
    ctr = S['_ctr']
    reach = max(1.5, far.max())
    s0 = np.clip(far[node] / reach, 0, 1) ** 1.3 * S.get('sway', 0.75)
    ph = (limb[node] * 0.618) % 1
    r2 = np.random.default_rng(7)
    cell, flip = r2.integers(0, cw * ch, len(p)), r2.random(len(p)) < 0.5
    x = norm(np.cross(d, up))
    y = np.cross(x, d)
    sag = S.get('sag', 0.12)
    puff = norm((p - ctr) * S.get('oval', [1, 1, 0.8]))
    for k in range(2 if crossed else 1):
        a, b = (x, y) if k == 0 else (y, -x)
        seg = bend if k == 0 else max(1, bend // 2)
        rows = seg + 1
        t = np.linspace(0, 1, rows)
        base = p - d * (h * S.get('sink', 0.12))[:, None]
        ease = np.stack([1 - S['hang'] * t, 1 - S['hang'] * t, np.ones(rows)], 1) if S.get('hang') else np.ones((rows, 3))
        mid = base[:, None] + d[:, None] * ease[None] * (h[:, None] * t)[..., None] - UP * ((sag * h)[:, None] * t ** 2)[..., None]
        V = np.stack([mid - a[:, None] * (w / 2)[:, None, None], mid + a[:, None] * (w / 2)[:, None, None]], 2)
        rel = (V - (base + d * (h * 0.5)[:, None])[:, None, None]) / w[:, None, None, None]
        N = norm(puff[:, None, None] * S.get('puff', 0.8) + b[:, None, None] * np.sign((b * (puff + UP * 0.7)).sum(1))[:, None, None, None] * 0.45 + rel * 0.7 + UP * 0.22)
        u0, v0 = cell % cw / cw, cell // cw / ch
        e = 0.004
        u = np.where(flip[:, None], [[1 - e, e]], [[e, 1 - e]])
        uv = np.stack([np.broadcast_to((u0[:, None] + u / cw)[:, None], (len(p), rows, 2)), np.broadcast_to(v0[:, None, None] + (e + t * (1 - 2 * e))[None, :, None] / ch, (len(p), rows, 2))], 3)
        c = np.empty((len(p), rows, 2, 3))
        c[..., 0] = ph[:, None, None]
        c[..., 1] = np.clip(s0[:, None] + 0.22 * t[None], 0, 1)[..., None]
        c[..., 2] = np.clip(ao[:, None] * (0.72 + 0.28 * t[None]), 0, 1)[..., None]
        i = np.arange(len(p))[:, None] * rows * 2 + np.arange(seg)[None] * 2
        i = i.ravel()
        m.add(sheet, V, np.concatenate([np.stack([i, i + 1, i + 3], 1), np.stack([i, i + 3, i + 2], 1)]), N, uv, c.reshape(-1, 3))


def wood(m, S, sk, chains, limb, far, budget, lod, seed):
    """Thickest and longest chains first until the budget is spent."""
    r2, bark, tile = np.random.default_rng(seed), S['bark'], S.get('tile', 0.7)
    reach, ph = max(1.5, far.max()), r2.uniform(0, 6.28, 3)
    lob = int(r2.integers(4, 7))

    def flare(z, th):
        f = S.get('flare', 0.6) * np.exp(-np.maximum(z + 0.05, 0) / 0.32)
        return 1 + f * np.clip(0.55 + 0.35 * np.cos(lob * th + ph[0]) + 0.25 * np.cos((lob - 2) * th + ph[1]), 0.05, 1.5) + 0.03 * np.sin(3 * th + z * 1.4 + ph[2])
    todo = []
    for run, pc, order in chains:
        L = np.linalg.norm(np.diff(sk.pos[run], axis=0), axis=1).sum()
        todo.append((sk.r[run[1 if pc >= 0 else 0]] * L ** 0.6 * (100 if pc < 0 else 1), run, pc))
    todo.sort(key=lambda t: -t[0])
    used = 0
    for _, run, pc in todo:
        P, R = sk.pos[run].copy(), sk.r[run].copy()
        rmax = R[1:].max() if len(R) > 1 else R[0]
        if pc >= 0:
            R[0] = min(R[1] * 1.3, sk.r[run[0]] * 0.74)
        sides = int(np.clip([5 + 46 * rmax, 3 + 24 * rmax, 3 + 8 * rmax][lod], 3, [16, 9, 5][lod]))
        gap = [0.22 + rmax * 0.5, 0.55 + rmax * 1.2, 1.4 + rmax * 3][lod]
        keep = [0]
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        for i in range(1, len(P) - 1):
            near = pc < 0 and P[i][2] < 1.0 and lod == 0
            if d[i] - d[keep[-1]] > (0.18 if near else gap) and d[-1] - d[i] > gap * 0.5:
                keep.append(i)
        keep = np.array(keep + [len(P) - 1])
        cost = (len(keep) - 1) * sides * 2
        if used + cost > budget and pc >= 0:
            continue
        used += cost
        Q, r, nd = P[keep], R[keep], run[keep]
        c = np.stack([np.full(len(nd), (limb[nd[-1]] * 0.618) % 1), np.clip(far[nd] / reach, 0, 1) ** 1.3 * S.get('sway', 0.75), np.clip(S['_ao'][nd] * 0.95, 0, 1) * np.clip(0.5 + 0.5 * (Q[:, 2] + 0.1) / 0.5, 0.35, 1)], 1)
        tube(m, bark, Q, r, sides, tile, c, S.get('snapped') and r[-1] > 0.02 and 'wood', flare if pc < 0 else None, r2.random(), r2.uniform(0, 6))


def finish(sk, S, rng):
    w = np.clip((sk.pos[:, 2] - 1.0) / 2.5, 0, 1)[:, None] * np.clip(1.4 - sk.r / 0.4, 0.3, 1)[:, None]
    g = S.get('gnarl', (0.08, 0.035))
    sk.pos += w * (Noise3(rng)(sk.pos, 0.55) * g[0] + Noise3(rng)(sk.pos, 1.7) * g[1])
    if S.get('knots'):
        sk.pos[:, :2] += (Noise3(rng)(sk.pos, 1.6)[:, :2] * S['knots'] * np.clip(sk.pos[:, 2] / 0.8, 0, 1)[:, None])
    sk.smooth(2, 0.5, 6)


def prune(sk, chains, rng, S):
    """Dead tree: most limbs are snapped off short, thin wood is gone."""
    out = []
    for run, pc, order in chains:
        if pc >= 0 and (sk.r[run[1]] < S['snapped'] or rng.random() < 0.25):
            continue
        if pc >= 0:
            if run[0] not in prune.alive:
                continue
            run = run[:max(3, int(len(run) * rng.uniform(0.25, 0.85)))]
        else:
            run = run[:int(len(run) * rng.uniform(0.6, 1.0))]
        prune.alive.update(run.tolist())
        out.append((run, pc, order))
    return out


def tree(kind, S, seed):
    S0 = S
    rng = np.random.default_rng(seed)
    sk, n_trunk = S['grow'](rng, S)
    finish(sk, S, rng)
    chains = sk.chains()
    if S.get('snapped'):
        prune.alive = set()
        chains = prune(sk, sorted(chains, key=lambda c: c[2]), rng, S)
    limb, far = owners(sk, n_trunk)
    S = dict(S)
    if S.get('leaf'):
        spr = sprays(sk, S, rng, n_trunk)
        if S.get('snapped'):
            ok = np.isin(spr[0], list(prune.alive))
            spr = tuple(a[ok] for a in spr)
        C = spr[1] + spr[2] * S['size'][1] * 0.35
        S['_ctr'] = np.array([*C[:, :2].mean(0), np.quantile(C[:, 2], S.get('heart', 0.4))])
        S['_ao'] = light(sk.pos, C[:400], S['size'][1] * 0.55 * (len(C) / min(len(C), 400)) ** 0.33, S.get('dense', 0.5))
        hi = np.quantile(S['_ao'][spr[0]], 0.93)
        S['_ao'] = np.clip(S['_ao'] / hi, 0.12, 1) ** 0.8
    else:
        spr, S['_ao'] = None, np.ones(len(sk.pos))
    lods = []
    for lod in range(3):
        m = Mesh()
        wood(m, S, sk, chains, limb, far, S['wood'][lod], lod, seed)
        if S.get('extra'):
            S['extra'](m, lod, seed)
        if spr and len(spr[0]):
            n = [len(spr[0]), S['sprays'][1], S['sprays'][2]][lod]
            leaves(m, S, rng, sk, limb, far, spr, n, [S.get('bend', 2), max(1, S.get('bend', 2) - 2), 1][lod], True, 1.0)
        lods.append(m.done())
    S0['_trunk'] = sk.pos[:n_trunk], sk.r[:n_trunk]
    return lods


def broken(S, P, R, k, seed):
    """Foot of the trunk below the break. `P`, `R` = centre line and radius before `fit`, `k` = its scale."""
    rng, cut = np.random.default_rng(seed + 77), float(np.clip(0.062 * S['height'], 0.42, 0.95))
    P, R = P * k, R * (k[0] + k[1]) / 2
    at = lambda z: np.array([np.interp(z, P[:, 2], P[:, 0]), np.interp(z, P[:, 2], P[:, 1]), z])
    z = np.array([-0.3, 0.0, 0.1, 0.22, 0.4, 0.62, 0.85])
    z = np.append(z[z < cut - 0.08], cut)
    Q, r = np.array([at(v) for v in z]), np.interp(z, P[:, 2], R)
    m, sides = Mesh(), 12
    th0, p = rng.uniform(0, 6.28), rng.uniform(0, 6.28, 2)
    lob = int(rng.integers(4, 7))
    flare = lambda h, th: 1 + S.get('flare', 0.3) * np.exp(-np.maximum(h + 0.05, 0) / 0.32) * np.clip(0.6 + 0.4 * np.cos(lob * th + p[0]), 0.05, 1.5)
    col = np.stack([np.zeros(len(z)), np.zeros(len(z)), np.clip(0.5 + (z + 0.1), 0.4, 1)], 1)
    tube(m, S['bark'], Q, r, sides, S.get('tile', 0.7), col, None, flare, 0, th0)
    V = m.parts[S['bark']]['v'][0]
    a = th0 + np.arange(sides + 1) / sides * 2 * np.pi
    V[-(sides + 1):, 2] += r[-1] * (0.35 * np.sin(a * 2 + p[1]) + 0.3 * np.sin(a * 5 + p[0]))
    lid(m, Q[-1] - UP * r[-1] * 0.55, r[-1] * 0.97, UP, sides, th0, (0, 0, 0.7))
    splinters(m, Q[-1] - UP * r[-1] * 0.45, r[-1], rng, (0, 0, 0.95), min(0.75, r[-1] * 3.2))
    out = m.done()
    for q in out.values():
        q['v'] = q['v'] - [0, 0, cut]
    return out, cut


def agave(kind, S, seed):
    rng = np.random.default_rng(seed)
    n, lods = 34, []
    el, az = [], []
    for k in range(n):
        el.append(1.45 - 1.25 * (k / n) ** 0.8 + rng.normal(0, 0.06))
        az.append(k * 2.39996 + rng.normal(0, 0.12))
    for lod in range(3):
        m, seg = Mesh(), [6, 3, 2][lod]
        for k in range(0, n, [1, 1, 2][lod]):
            L, W = rng.uniform(0.75, 0.95) * (0.62 + 0.38 * min(1, k / 12)), rng.uniform(0.13, 0.17) * [1, 1.05, 1.5][lod]
            t, e, a = np.linspace(0, 1, seg + 1), el[k], az[k]
            bend = e - 0.35 * t + 0.5 * t ** 2 * (0.4 if k % 5 else -1.6)
            o, side = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0])
            Q = np.concatenate([[[0, 0, 0]], np.cumsum((np.cos(bend[1:, None]) * o + np.sin(bend[1:, None]) * UP) * L / seg, 0)]) + o * 0.05 + UP * 0.03
            w = W * np.clip(np.interp(t, [0, 0.12, 0.45, 0.8, 1], [0.75, 0.62, 1.0, 0.55, 0.02]), 0.02, 1) / 2
            nor = np.sin(bend)[:, None] * -o + np.cos(bend)[:, None] * UP
            V = np.stack([Q - side * w[:, None] + nor * w[:, None] * 0.55, Q, Q + side * w[:, None] + nor * w[:, None] * 0.55], 1)
            N = np.stack([norm(nor + side * 0.5), nor, norm(nor - side * 0.5)], 1)
            uv = np.stack(np.broadcast_arrays(np.array([0.02, 0.5, 0.98])[None], t[:, None]), 2)
            c = np.stack(np.broadcast_arrays(0.0, 0.0, np.clip(0.3 + 0.75 * t, 0, 1)[:, None] * np.ones((1, 3))), 2)
            i = (np.arange(seg)[:, None] * 3 + np.arange(2)[None]).ravel()
            m.add('agave', V, np.concatenate([np.stack([i, i + 1, i + 4], 1), np.stack([i, i + 4, i + 3], 1)]), N, uv, c.reshape(-1, 3))
        lods.append(m.done())
    return lods


def trellis(m, lod, rng_seed):
    """Posts and wires of a vine row."""
    rng = np.random.default_rng(rng_seed)
    c = lambda n: np.stack([np.zeros(n), np.zeros(n), np.linspace(0.6, 1, n)], 1)
    for x in (-2.9, 0.0, 2.9):
        lean = rng.normal(0, 0.03, 2)
        P = np.array([[x, 0, -0.2], [x + lean[0], lean[1], 1.72]])
        tube(m, 'bark_dead', P, np.array([0.045, 0.04]), [6, 4, 3][lod], 0.6, c(2))
        if lod == 0:
            lid(m, P[1], 0.04, UP, 6, 0, (0, 0, 1), 0.01)
    if lod < 2:
        for z in (0.75, 1.2, 1.62):
            tube(m, 'bark_dead', np.array([[-3, 0, z], [0, 0, z - 0.02], [3, 0, z]]), np.full(3, 0.006 + 0.004 * lod), 3, 0.6, np.ones((3, 3)) * [0, 0, 0.6])


def palm(kind, S, seed):
    rng = np.random.default_rng(seed)
    H = S['height'] - 1.9
    lean = rng.uniform(0.3, 1.5)
    a = rng.uniform(0, 6.28)
    z = np.linspace(-0.3, H, 44)
    u = np.clip(z / H, 0, 1)
    P = np.stack([np.cos(a) * lean * u ** 1.7, np.sin(a) * lean * u ** 1.7, z], 1)
    R = S['trunk'] * (0.82 + 0.35 * np.exp(-u * 9) + 0.05 * np.sin(z * 11)) * (1 + 0.25 * np.clip((u - 0.93) / 0.07, 0, 1))
    top, fr = P[-1], []
    n = 46
    for k in range(n):
        t = k / n
        el = 1.35 - 2.35 * t ** 1.15 + rng.normal(0, 0.08)
        az = k * 2.39996 + rng.uniform(-0.2, 0.2)
        fr.append((az, el, rng.uniform(0.88, 1.1) * (0.75 + 0.25 * min(1, t * 5)), t))
    lods = []
    for lod in range(3):
        m = Mesh()
        keep = np.unique(np.linspace(0, len(P) - 1, [26, 10, 5][lod]).astype(int))
        sway = np.stack([np.zeros(len(keep)), u[keep] ** 2 * 0.1, np.clip(0.45 + z[keep] / 1.2, 0.45, 1) * np.where(u[keep] > 0.93, 0.6, 1)], 1)
        tube(m, S['bark'], P[keep], R[keep], [12, 7, 4][lod], S['tile'], sway)
        seg, use = [6, 4, 2][lod], fr[::[1, 2, 3][lod]]
        for k, (az, el, s, t) in enumerate(use):
            L, W = S['size'][1] * s, S['size'][0] * s * [1, 1.35, 1.8][lod]
            Q, d, e = [top + [0, 0, 0.05]], np.array([np.cos(az) * np.cos(el), np.sin(az) * np.cos(el), np.sin(el)]), el
            for i in range(seg):
                Q.append(Q[-1] + d * L / seg)
                e -= (0.62 + 0.35 * np.cos(e)) * 1.7 / seg * (0.5 + i / seg)
                e = max(e, -1.45)
                d = np.array([np.cos(az) * np.cos(e), np.sin(az) * np.cos(e), np.sin(e)])
            Q = np.array(Q)
            T = norm(np.gradient(Q, axis=0))
            side = np.array([-np.sin(az), np.cos(az), 0])
            nor = np.cross(side, T) * -1
            tt = np.linspace(0, 1, seg + 1)
            fold = 0.32 * W
            V = np.stack([Q - side * W / 2 * 0.9 + nor * -fold * 0.5, Q, Q + side * W / 2 * 0.9 + nor * -fold * 0.5], 1)
            N = np.stack([norm(nor - side * 0.5), nor, norm(nor + side * 0.5)], 1)
            N = norm(N * np.sign(N[..., 2:3] + 0.4) + UP * 0.25)
            c0 = (k % 4) / 4
            uv = np.stack(np.broadcast_arrays(c0 + np.array([0.003, 0.125, 0.247])[None], (0.004 + tt * 0.99)[:, None]), 2)
            dead = t > 0.86
            c = np.stack(np.broadcast_arrays((az * 0.37) % 1, (0.1 + 0.55 * tt ** 1.3)[:, None] * (0.4 if dead else 1), np.clip(1.05 - t * 0.75, 0.3, 1) * np.ones((1, 3))), 2)
            i = (np.arange(seg)[:, None] * 3 + np.arange(2)[None]).ravel()
            m.add(S['leaf'], V, np.concatenate([np.stack([i, i + 1, i + 4], 1), np.stack([i, i + 4, i + 3], 1)]), N, uv, c.reshape(-1, 3))
        lods.append(m.done())
    S['_trunk'] = P, R
    return lods


def egg(r, a=0.62, b=0.8):
    return lambda u: r * np.sin(np.clip(u, 0.01, 0.99) ** a * np.pi) ** b + 0.1


KINDS = {
    'oak': dict(grow=crown, height=12.5, variants=4, fork=(1.9, 2.7), r=5.3, centre=7.4, half=4.6, floor=2.3, trunk=0.34, points=11000, leaf='oak', bark='bark_oak', size=(0.86, 0.9), sprays=(1550, 420, 110), wood=(3600, 800, 150), gaps=5, flare=0.95, gnarl=(0.13, 0.05), tile=0.7, dense=0.45),
    'linden': dict(grow=crown, height=12, variants=3, fork=(2.3, 2.8), r=3.9, centre=7.3, half=4.9, lumps=22, gaps=4, floor=2.6, trunk=0.24, points=9000, leaf='linden', bark='bark_linden', size=(0.84, 0.88), sprays=(1350, 380, 100), wood=(2600, 600, 120), rise=(0.6, 1.2), flare=0.5, dense=0.5),
    'apple': dict(grow=crown, height=4.4, variants=4, fork=(0.95, 1.25), r=2.2, centre=2.85, half=1.55, lumps=13, gaps=5, floor=1.35, trunk=0.13, points=3500, step=0.12, see=1.8, kill=0.2, reach=(5, 8), leaf='apple', bark='bark_olive', size=(0.6, 0.62), sprays=(620, 190, 55), wood=(1700, 450, 90), flare=0.35, gnarl=(0.07, 0.05), tile=0.5, dense=0.6),
    'olive': dict(grow=crown, height=4.8, variants=4, fork=(0.9, 1.4), r=2.5, centre=3.1, half=1.75, lumps=12, gaps=3, floor=1.5, trunk=0.26, points=4200, step=0.13, see=2, kill=0.2, reach=(6, 10), limbs=(3, 5), leaf='olive', bark='bark_olive', size=(0.85, 0.9), sprays=(480, 170, 52), wood=(2400, 600, 120), flare=0.9, gnarl=(0.12, 0.08), knots=0.09, power=2.0, tile=0.6, dense=0.38, raise_=0.2),
    'acacia': dict(grow=crown, height=5.5, variants=4, fork=(1.0, 1.7), r=3.5, centre=4.55, half=0.85, lumps=17, gaps=3, span=1.3, flat=0.45, floor=3.2, trunk=0.17, points=4200, step=0.15, see=3.6, kill=0.24, reach=(8, 13), rise=(0.55, 1.0), limbs=(3, 5), leaf='acacia', bark='bark_olive', size=(1.05, 1.1), sprays=(460, 165, 50), wood=(2300, 600, 120), flare=0.3, gnarl=(0.16, 0.08), face=1.8, heart=0.1, dense=0.3, oval=[0.6, 0.6, 1.2], tile=0.6),
    'willow': dict(grow=crown, height=9.5, variants=3, fork=(1.6, 2.3), r=3.9, centre=6.4, half=3.1, lumps=16, gaps=2, span=1.35, floor=3.4, trunk=0.40, points=5500, rise=(0.7, 1.2), leaf='willow', bark='bark_willow', size=(0.62, 2.5), sprays=(760, 250, 80), wood=(2400, 600, 130), hang=0.8, bend=4, sink=0.04, sag=1.3, long=1.25, sway=1.0, swell=0.5, flare=0.8, dense=0.35, tile=0.8),
    'baretree': dict(grow=crown, height=12, variants=4, fork=(2.0, 3.0), r=3.9, centre=7.2, half=4.7, lumps=18, floor=2.8, trunk=0.20, points=7000, leaf='bare', bark='bark_olive', size=(1.15, 1.25), sprays=(720, 240, 70), wood=(4200, 1000, 170), rise=(0.7, 1.25), raise_=0.45, follow=1.1, face=0.3, flare=0.5, dense=0.12, sag=0.0, tile=0.7),
    'deadtree': dict(grow=crown, height=8, variants=4, fork=(2.4, 3.8), r=3.2, centre=5.6, half=2.8, lumps=9, gaps=4, floor=3.0, trunk=0.22, points=2600, leaf='bare', bark='bark_dead', size=(0.8, 0.95), sprays=(60, 26, 10), wood=(2600, 700, 150), snapped=0.028, flare=0.8, gnarl=(0.16, 0.08), dense=0.05, r_twig=0.05, tile=0.8),
    'birch': dict(grow=leader, height=13, variants=4, top=11.6, points=5200, profile=egg(1.95, 0.7, 1.0), trunk=0.165, leaf='birch', bark='bark_birch', size=(0.66, 0.95), sprays=(980, 310, 96), wood=(2600, 600, 120), hang=0.6, bend=3, sink=0.05, sag=0.8, sway=0.95, flare=0.5, gnarl=(0.05, 0.025), dense=0.35, tile=0.6, **{'from': 2.7}),
    'poplar': dict(grow=leader, height=19, variants=3, top=17.6, points=6500, profile=lambda u: 1.35 * np.sin(np.clip(u, 0.01, 0.985) ** 0.75 * np.pi) ** 0.55 + 0.15, trunk=0.26, trop=(0, 0, 1.15), low=0.95, leaf='poplar', bark='bark_willow', size=(0.8, 1.05), sprays=(1250, 360, 100), wood=(2200, 600, 120), raise_=1.3, oval=[1, 1, 0.12], flare=0.5, gnarl=(0.04, 0.02), dense=0.5, face=0.25, tile=0.8, **{'from': 1.6}),
    'pine': dict(grow=scots, height=16, variants=4, trunk=0.235, leaf='pine', bark='bark_pine', size=(1.05, 1.05), sprays=(520, 190, 62), wood=(2300, 600, 120), r_twig=0.0125, raise_=0.45, flare=0.45, dense=0.4, sag=0.05, tile=0.8),
    'stonepine': dict(grow=crown, height=11, variants=3, fork=(5.2, 6.4), r=4.4, centre=8.7, half=1.75, lumps=20, gaps=2, span=1.15, floor=7.0, trunk=0.30, points=5200, rise=(0.45, 0.95), reach=(9, 14), leaf='stonepine', bark='bark_pine', size=(1.25, 1.2), sprays=(560, 200, 62), wood=(2200, 600, 130), wob=0.14, lean=0.05, raise_=0.6, heart=0.15, flare=0.35, dense=0.45, sag=0.0, tile=0.8),
    'spruce': dict(grow=whorls, height=18, variants=4, top=17.6, r=3.5, taper=(0.42, 1.15), trunk=0.22, leaf='spruce', bark='bark_spruce', size=(0.68, 1.02), sprays=(1450, 470, 165), upright=0.3, curtain=0.5, leader=15.2, wood=(1900, 450, 90), r_twig=0.05, face=1.6, follow=1.3, outward=0.25, raise_=-0.18, oval=[1, 1, 0.25], sway=0.45, flare=0.5, dense=0.5, sag=0.1, tile=0.7, **{'from': 1.0}),
    'cypress': dict(grow=leader, height=13, variants=3, top=12.4, points=4200, profile=lambda u: 0.88 * np.sin(np.clip(u, 0.02, 0.97) ** 0.62 * np.pi) ** 0.62 + 0.08, trunk=0.18, trop=(0, 0, 1.4), leaf='cypress', bark='bark_oak', size=(0.75, 1.2), sprays=(620, 230, 72), wood=(900, 260, 70), raise_=2.2, oval=[1, 1, 0.08], sway=0.35, flare=0.35, dense=0.6, face=0.2, tile=0.6, **{'from': 0.6}),
    'palm': dict(make=palm, height=10, variants=4, trunk=0.19, leaf='palm', bark='bark_palm', size=(0.98, 3.7), tile=0.75),
    'bush': dict(grow=thicket, box=(1.25, 1.25, 1.9), variants=4, stems=11, ragged=1.1, shoots=16, stool=0.34, leaf='hazel', bark='bark_olive', size=(0.72, 0.75), sprays=(230, 90, 30), wood=(900, 200, 30), skirt=0.27, dense=0.9, tile=0.5, sway=0.5),
    'hedge': dict(grow=thicket, box=(2.25, 0.9, 2.1), variants=4, stems=14, ragged=0.8, shoots=26, row=True, square=3.0, leaf='hornbeam', bark='bark_olive', size=(0.66, 0.66), sprays=(420, 160, 52), wood=(1500, 300, 40), points=2600, skirt=0.24, stool=0.2, thick=0.03, dense=0.9, tile=0.5, sway=0.35),
    'scrub': dict(grow=thicket, box=(0.9, 0.9, 1.1), variants=4, stems=8, ragged=0.35, leaf='scrub', bark='bark_dead', size=(0.5, 0.5), sprays=(150, 60, 20), wood=(800, 180, 24), points=800, skirt=0.1, thick=0.016, dense=0.7, tile=0.4, sway=0.35),
    'vine': dict(grow=thicket, box=(3.0, 0.45, 1.6), variants=3, stems=6, row=True, square=4.0, bole=0.42, leaf='vine', bark='bark_oak', size=(0.62, 0.66), sprays=(210, 90, 34), wood=(1300, 260, 40), points=1300, skirt=0.42, stool=0.03, thick=0.028, dense=0.8, tile=0.4, sway=0.35, extra=trellis),
    'agave': dict(make=agave, variants=2, as_is=True),
}


SEEDS = sorted([*KINDS, 'log', 'stump'])


def fit(kind, S, lods):
    """Brings a variant to its place in plants.ts: height for trees, half extents for masses."""
    V = rest(lods[0])
    if S.get('as_is'):
        return np.ones(3)
    if 'box' in S:
        hx, hy, H = S['box']
        k = np.array([hx / np.quantile(np.abs(V[:, 0]), 0.985), hy / np.quantile(np.abs(V[:, 1]), 0.985), H / np.quantile(V[:, 2], 0.985)])
    else:
        k = np.full(3, S['height'] / np.quantile(V[:, 2], 0.9985))
    for m in lods:
        for p in m.values():
            p['v'] = p['v'] * k
            p['n'] = norm(p['n'] / k)
    return k


def write_glb(path, nodes):
    js = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[])
    blob, mats = bytearray(), {}

    def view(a, kind, comp, target, norm_=False, box=False):
        while len(blob) % 4:
            blob.append(0)
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob.extend(a.tobytes())
        acc = dict(bufferView=len(js['bufferViews']) - 1, componentType=comp, count=len(a), type=kind)
        if norm_:
            acc['normalized'] = True
        if box:
            acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        js['accessors'].append(acc)
        return len(js['accessors']) - 1
    for name, mesh, up in nodes:
        prims = []
        for sheet, p in mesh.items():
            if sheet not in mats:
                mats[sheet] = len(mats)
                js['materials'].append(dict(name=sheet, doubleSided=True))
            y = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).astype(np.float32)
            uv = np.stack([p['uv'][:, 0], 1 - p['uv'][:, 1]], 1).astype(np.float32)
            col = np.clip(np.round(np.concatenate([p['c'], np.ones((len(p['c']), 1))], 1) * 255), 0, 255).astype(np.uint8)
            prims.append(dict(attributes=dict(POSITION=view(y(p['v']), 'VEC3', 5126, 34962, box=True), NORMAL=view(y(p['n']), 'VEC3', 5126, 34962), TEXCOORD_0=view(uv, 'VEC2', 5126, 34962), COLOR_0=view(col, 'VEC4', 5121, 34962, True)),
                              indices=view(p['t'].astype(np.uint32).ravel(), 'SCALAR', 5125, 34963), material=mats[sheet]))
        js['meshes'].append(dict(name=name, primitives=prims))
        js['nodes'].append(dict(name=name, mesh=len(js['meshes']) - 1, translation=[0, up, 0]))
    while len(blob) % 4:
        blob.append(0)
    js['buffers'].append(dict(byteLength=len(blob)))
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))


def make(kind, scratch):
    S = {k.rstrip('_'): v for k, v in KINDS[kind].items()}
    nodes = []
    for v in range(S['variants']):
        lods = S.get('make', tree)(kind, S, 1000 * (1 + SEEDS.index(kind)) + v)
        k = fit(kind, S, lods)
        nodes += [(f'{"abcdef"[v]}_lod{i}', m, 0) for i, m in enumerate(lods)]
        if 'height' in S:
            foot, cut = broken(S, *S['_trunk'], k, v)
            nodes.append((f'{"abcdef"[v]}_stump', foot, cut))
        V = rest(lods[0])
        print(kind, 'abcdef'[v], [tris(m) for m in lods], 'from', V.min(0).round(1), 'to', V.max(0).round(1), flush=True)
    raw = Path(scratch) / f'{kind}.glb'
    write_glb(raw, nodes)
    subprocess.run(['node', 'tools/blender/pack.mjs', str(raw), str(OUT / f'{kind}.glb')], cwd=ROOT, check=True)


if __name__ == '__main__':
    for k in sys.argv[2:] or KINDS:
        make(k, sys.argv[1])
