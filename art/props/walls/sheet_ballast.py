"""Sheet mason_ballast: 2.5 x 2.5 m of crushed granite as it lies under a railway, blown snow in its hollows. python art/props/walls/sheet_ballast.py"""
import numpy as np

import hf
from hf import smooth

f = hf.Field(2.5, 2.5, seed=61)
g = f.g
fine, mid, wide = f.fbm(0.010, 1, 3), f.fbm(0.05, 2, 3), f.fbm(0.55, 3, 3)
h, col = np.full_like(fine, -0.05), np.zeros(fine.shape + (3,))
GREY = np.array([[0.20, 0.20, 0.205], [0.27, 0.265, 0.26], [0.15, 0.15, 0.155], [0.23, 0.205, 0.18], [0.32, 0.315, 0.31]])
for n, high, share in ((1500, 0.0, 1.0), (1300, 0.012, 0.55), (900, 0.022, 0.35)):
    p = np.stack([g.uniform(0, f.L, n), g.uniform(0, f.H, n)], -1)
    who, d = f.cells(p, 1.0, (0.006 * mid, 0.006 * fine), 0.0015)
    lean, tone, up = g.normal(0, 0.45, (n, 2)), GREY[g.integers(0, 5, n)] * g.uniform(0.75, 1.25, (n, 1)), high + g.uniform(-0.010, 0.012, n)
    dx, dy = f.x - p[who, 0], f.y - p[who, 1]
    dx, dy = dx - np.round(dx / f.L) * f.L, dy - np.round(dy / f.H) * f.H
    r = np.clip(d / 0.016, 0, 1)
    z = up[who] + 0.030 * np.minimum(r * 1.5, 1) + lean[who, 0] * dx + lean[who, 1] * dy + 0.0015 * fine
    m = (g.uniform(0, 1, n) < share)[who] & (r > 0.12) & (z > h)
    h = np.where(m, z, h)
    col = np.where(m[..., None], tone[who] * (1 + 0.16 * fine + 0.12 * mid)[..., None], col)
rust = smooth(0.2, 1.1, wide + 0.4 * mid)[..., None] * 0.35
col = col * (1 - rust) + col * np.array([1.1, 0.72, 0.46]) * rust
low = f.blur(h, 0.10) - h
snow = np.clip(smooth(0.000, 0.012, low + 0.010 * f.fbm(0.35, 9, 3) - 0.004), 0, 1)
h = h + snow * np.clip(low, 0, None) * 0.8
col = col * (1 - snow[..., None]) + np.array([0.74, 0.78, 0.83]) * (1 + 0.04 * mid)[..., None] * snow[..., None]
hf.write('mason_ballast', f, h, np.clip(col, 0, 0.95), 0.92 - 0.12 * snow, ao=f.occlusion(h, 0.06))
hf.shade('mason_ballast', hf.RAW.parent / 'look' / 'mason_ballast.jpg')
