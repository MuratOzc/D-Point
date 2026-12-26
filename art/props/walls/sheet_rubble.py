"""Sheet mason_rubble: 2.5 x 2.5 m of what a house leaves: bricks, stones, plaster, splinters and dust, seen from above. python art/props/walls/sheet_rubble.py"""
import numpy as np
from scipy.spatial.transform import Rotation

import hf
from hf import look, smooth

f = hf.Field(2.5, 2.5, seed=31)
g = f.g
fine, mid = f.fbm(0.012, 1, 4), f.fbm(0.07, 2, 4)
h = 0.012 * f.fbm(0.35, 3, 4) + 0.004 * mid + 0.0016 * fine
col = np.array([0.215, 0.180, 0.142]) * (1 + 0.25 * mid + 0.22 * fine)[..., None]
grit = np.stack([g.uniform(0, f.L, 16000), g.uniform(0, f.H, 16000)], -1)
who, d = f.cells(grit, 1.0, (0.003 * fine, 0.003 * mid), 0.0008)
size = (g.uniform(0, 1, 16000) ** 3)[who]
b = np.sqrt(np.clip(d / 0.008, 0, 1)) * size
h = h + 0.010 * b
col = col * (1 - 0.6 * smooth(0.1, 0.5, b))[..., None] + np.array([[0.26, 0.115, 0.07], [0.34, 0.315, 0.27], [0.22, 0.20, 0.17], [0.30, 0.27, 0.22]])[g.integers(0, 4, 16000)][who] * (0.6 * smooth(0.1, 0.5, b))[..., None]
rough = np.full_like(h, 0.93)
sc, _ = look('stone', f.x, f.y, 0.6)
grain = 0.5 + 0.5 * sc.mean(-1) / sc.mean()
RED = np.array([[0.205, 0.084, 0.055], [0.175, 0.072, 0.050], [0.235, 0.105, 0.066], [0.255, 0.132, 0.084], [0.115, 0.058, 0.047]])


def drop(cx, cy, half, rot, tone, sunk, chip, seed):
    """A lump lying on what is there: the upper faces of a turned box with rough edges."""
    global h, col
    R = rot.as_matrix()
    r = float(np.linalg.norm(half)) * 1.05
    s = f.s
    i = np.arange(int((cx - r) * s), int((cx + r) * s) + 1)
    j = np.arange(int((f.H - cy - r) * s), int((f.H - cy + r) * s) + 1)
    J, I = np.meshgrid(j, i, indexing='ij')
    x, y = (I + 0.5) / s - cx, (f.H - (J + 0.5) / s) - cy
    jj, ii = J % f.m, I % f.n
    n1, n2 = mid[jj, ii], fine[jj, ii]
    lo, hi, lit = np.full(x.shape, -9.0), np.full(x.shape, 9.0), np.zeros(x.shape)
    for a in range(3):
        q = R[:, a]
        o, dz = x * q[0] + y * q[1], q[2]
        w = half[a] * (1 - chip * 0.10 * np.clip(n1, -1, 1)) - 0.0025 * np.abs(n2)
        if abs(dz) < 1e-3:
            dz = 1e-3
        t0, t1 = np.minimum((-w - o) / dz, (w - o) / dz), np.maximum((-w - o) / dz, (w - o) / dz)
        lo = np.maximum(lo, t0)
        hi = np.minimum(hi, t1)
    inn = hi > lo
    if not inn.any():
        return
    base = h[jj, ii]
    z = hi + np.median(base[inn]) + float(np.abs(R[2] * half).sum()) * (1 - sunk)
    m = inn & (z > base)
    c = tone * (grain[jj, ii] * (1 + 0.12 * n1 + 0.10 * n2))[..., None]
    lime = smooth(0.1, 0.7, n1 + 0.4 * n2 + seed) * 0.6
    c = c * (1 - lime[..., None]) + np.array([0.29, 0.262, 0.215]) * lime[..., None]
    h[jj[m], ii[m]] = z[m] + 0.0015 * n2[m]
    col[jj[m], ii[m]] = c[m]


for step in range(3):
    for i in range((170, 210, 120)[step]):
        k = g.uniform()
        rot = Rotation.from_euler('xyz', [g.normal(0, 0.35), g.normal(0, 0.35), g.uniform(0, 6.283)]) * Rotation.from_euler('x', g.choice([0, 1.5708], p=[0.75, 0.25]))
        c = g.uniform(0, f.L), g.uniform(0, f.H)
        if k < 0.60:
            drop(*c, np.array([0.125 if g.uniform() < 0.45 else g.uniform(0.04, 0.09), 0.058, 0.032]), rot, RED[g.integers(5)] * g.uniform(0.8, 1.15), g.uniform(0.3, 0.9), 1.0, g.uniform(-0.8, 0.2))
        elif k < 0.80:
            s = g.uniform(0.03, 0.10)
            drop(*c, np.array([s, s * g.uniform(0.5, 0.9), 0.011]), rot, np.array([0.46, 0.43, 0.375]) * g.uniform(0.75, 1.1), 0.5, 2.5, -1)
        elif k < 0.95:
            s = g.uniform(0.03, 0.085)
            drop(*c, np.array([s, s * 0.75, s * 0.6]), rot, np.array([0.25, 0.23, 0.20]) * g.uniform(0.7, 1.2), g.uniform(0.4, 0.9), 2.5, -1)
        else:
            drop(*c, np.array([g.uniform(0.15, 0.42), g.uniform(0.015, 0.045), 0.011]), rot, np.array([0.13, 0.10, 0.075]) * g.uniform(0.5, 1.4), 0.6, 1, -1)
    dust = smooth(-0.15, 0.9, f.fbm(0.2, 40 + step, 4)) * 0.75
    low = h - f.blur(h, 0.05)
    fill = np.clip(dust * smooth(0.012, -0.012, low), 0, 1)
    h = h + fill * np.clip(f.blur(h, 0.03) - h, 0, None) * 0.7
    col = col * (1 - 0.8 * fill[..., None]) + np.array([0.245, 0.215, 0.175]) * (1 + 0.2 * fine + 0.15 * mid)[..., None] * 0.8 * fill[..., None]
veil = smooth(-0.4, 0.8, f.fbm(0.4, 50, 3)) * 0.28
col = col * (1 - veil[..., None]) + np.array([0.29, 0.26, 0.215]) * veil[..., None]
h = np.clip(h, np.percentile(h, 0.1), np.percentile(h, 99.9))
hf.write('mason_rubble', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.10))
hf.shade('mason_rubble', hf.RAW.parent / 'look' / 'mason_rubble.jpg')
