"""Sheet mason_concrete: 2.5 x 2.5 m of old board-marked concrete, spalled, rust-streaked. python art/props/walls/sheet_concrete.py"""
import numpy as np

import hf
from hf import look, smooth

f = hf.Field(2.5, 2.5, seed=21)
g = f.g
fine, mid, wide = f.fbm(0.01, 1, 3), f.fbm(0.08, 2, 4), f.fbm(0.7, 3, 4)
B = 20
b = np.minimum((np.mod(f.y + 0.002 * f.fbm(0.6, 4, 2), f.H) / f.H * B).astype(int), B - 1)
yb = np.mod(f.y, f.H / B)
fin = np.exp(-(np.minimum(yb, f.H / B - yb) / 0.0022) ** 2)
grain = f.fbm(0.03, 5, 4, (9, 0.45))
h = g.uniform(-0.0014, 0.0014, B)[b] + 0.0007 * grain + 0.0016 * fin * smooth(-0.3, 0.6, f.noise(0.3, 6)) + 0.0018 * wide + 0.0003 * fine
holes = smooth(1.05, 1.3, f.noise(0.012, 7) + 0.35 * f.noise(0.25, 8))
h = h - 0.004 * holes
top = f.fbm(0.30, 9, 5) + 0.6 * f.noise(1.1, 10)
spall = smooth(0.86, 0.885, top)
seeds = np.stack([g.uniform(0, f.L, 9000), g.uniform(0, f.H, 9000)], -1)
who, d = f.cells(seeds, 1.0, (0.004 * mid, 0.004 * fine), 0.0008)
peb = np.sqrt(np.clip(d / 0.007 - 0.25 - 0.3 * mid, 0, 1))
h = h - spall * (0.021 - 0.009 * peb * g.uniform(0.3, 1, 9000)[who] - 0.004 * mid)
seeds2 = np.stack([g.uniform(0, f.L, 12), g.uniform(0, f.H, 12)], -1)
_, dc = f.cells(seeds2, 1.0, (0.12 * f.fbm(0.4, 11, 5), 0.12 * f.fbm(0.4, 12, 5)), 0.0005)
crack = (1 - smooth(0.0005, 0.0028, dc)) * smooth(-0.1, 0.4, f.fbm(0.5, 13, 3))
h = h - 0.005 * crack
sc, _ = look('concrete', f.x, f.y, 2.5 / 6.0606)
sp, _ = look('plaster_grey', f.x, f.y, 2.5 / 4.7619)
lum = lambda c: c.mean(-1, keepdims=True) / c.mean()
tone = 1 + g.uniform(-0.09, 0.09, B)[b] + 0.10 * mid + 0.10 * wide + 0.05 * grain
col = np.array([0.262, 0.252, 0.230]) * (0.4 + 0.6 * lum(sc)) * (0.62 + 0.38 * lum(sp)) * tone[..., None] * (1 - 0.35 * fin - 0.5 * holes)[..., None]
stone = np.array([[0.30, 0.27, 0.23], [0.22, 0.20, 0.18], [0.36, 0.33, 0.29], [0.27, 0.21, 0.16]])[g.integers(0, 4, 9000)][who] * (0.55 + 0.55 * peb)[..., None]
col = col * (1 - spall[..., None]) + stone * spall[..., None]
col = col * (1 - 0.6 * crack[..., None])
wet = smooth(0.05, 1.1, f.fbm(0.11, 14, 3, (0.4, 6)) + 0.5 * f.noise(0.9, 15)) * 0.45
col = col * (1 - wet[..., None] * np.array([0.75, 0.78, 0.86]))
rust = smooth(0.75, 1.3, f.fbm(0.05, 16, 3, (0.45, 7)) + 0.75 * f.noise(0.5, 17)) * 0.38
col = col * (1 - rust[..., None]) + np.array([0.20, 0.095, 0.035]) * rust[..., None]
moss = smooth(0.7, 1.15, f.fbm(0.25, 18, 5) + 0.35 * f.noise(1.0, 19)) * 0.6
col = col * (1 - moss[..., None]) + np.array([0.085, 0.090, 0.045]) * moss[..., None]
rough = np.clip(0.84 + 0.07 * mid + 0.08 * spall, 0.6, 1)
h, col, rough = hf.scars(f, h, col, rough, 16, 0.017, 31, np.array([0.34, 0.32, 0.29]))
h, col, rough = hf.scars(f, h, col, rough, 3, 0.05, 32, np.array([0.33, 0.31, 0.28]))
hf.write('mason_concrete', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.03), strength=1.15)
hf.shade('mason_concrete', hf.RAW.parent / 'look' / 'mason_concrete.jpg')
