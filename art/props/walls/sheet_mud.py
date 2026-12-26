"""Sheet mason_mud: 3 x 3 m of mud plaster with straw and drying cracks; where it has come off, sun-dried bricks. python art/props/walls/sheet_mud.py"""
import numpy as np

import hf
from hf import look, smooth

f = hf.Field(3.0, 3.0, seed=71)
g = f.g
fine, mid, wide = f.fbm(0.012, 1, 3), f.fbm(0.09, 2, 4), f.fbm(0.8, 3, 4)
straw = smooth(0.9, 1.25, f.fbm(0.018, 4, 2, (5, 0.35))) + smooth(0.95, 1.3, f.fbm(0.016, 5, 2, (0.5, 4)))
trowel = f.fbm(0.20, 6, 4, (2.4, 0.7))
h = 0.006 * wide + 0.0045 * trowel + 0.0014 * mid + 0.0007 * fine + 0.0012 * straw
seeds = np.stack([g.uniform(0, f.L, 260), g.uniform(0, f.H, 260)], -1)
_, d = f.cells(seeds, 1.0, (0.03 * f.fbm(0.12, 7, 4), 0.03 * f.fbm(0.12, 8, 4)), 0.0006)
crack = (1 - smooth(0.0006, 0.0035, d)) * smooth(0.0, 0.5, f.fbm(0.6, 9, 3))
c1, _ = look('plaster_ochre', f.x, f.y, 3.0)
lum = c1.mean(-1, keepdims=True) / c1.mean()
col = np.array([0.400, 0.290, 0.185]) * (0.45 + 0.55 * lum) * (1 + 0.12 * wide + 0.08 * mid + 0.06 * trowel)[..., None]
col = col * (1 - 0.18 * straw[..., None]) + np.array([0.52, 0.42, 0.25]) * 0.18 * straw[..., None]
rows, w = 22, 0.375
yy = np.mod(f.y + 0.016 * f.fbm(0.22, 14, 3), f.H)
row = np.minimum((yy / f.H * rows).astype(int), rows - 1)
v = np.mod(yy, f.H / rows)
u = f.x + (row % 2) * w / 2 + 0.022 * f.fbm(0.16, 10, 3)
k = (np.floor(np.mod(u, f.L) / w).astype(int) + row * 17) % 400
u = np.mod(u, w)
e = np.minimum(np.minimum(u, w - u) - 0.008, np.minimum(v, f.H / rows - v) - 0.007) + 0.004 * mid
b = smooth(-0.004, 0.026, e)
hb = -0.040 + 0.015 * b + 0.007 * mid + 0.004 * trowel + g.uniform(-0.006, 0.004, 400)[k] * b
cb = np.array([0.330, 0.225, 0.140]) * g.uniform(0.78, 1.2, (400, 1))[k] * (0.55 + 0.45 * lum) * (0.74 + 0.26 * b)[..., None]
off = f.fbm(0.55, 11, 6) + 0.45 * f.noise(1.4, 12)
bare = smooth(0.70, 0.725, off)
h = (h - 0.007 * crack) * (1 - bare) + hb * bare
col = col * (1 - 0.55 * crack[..., None])
col = col * (1 - bare[..., None]) + cb * bare[..., None]
wash = smooth(0.1, 1.2, f.fbm(0.10, 13, 3, (0.4, 6))) * 0.25
col = col * (1 - wash[..., None] * np.array([0.7, 0.8, 0.9]))
h, col, rough = hf.scars(f, h, col, np.full_like(h, 0.93), 26, 0.020, 31, np.array([0.45, 0.34, 0.22]))
hf.write('mason_mud', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.05), strength=1.1)
hf.shade('mason_mud', hf.RAW.parent / 'look' / 'mason_mud.jpg')
