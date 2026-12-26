"""Sheet mason_plaster: 3 x 3 m of lime plaster, almost white so that a vertex colour can paint it. python art/props/walls/sheet_plaster.py"""
import numpy as np

import hf
from hf import look, smooth

f = hf.Field(3.0, 3.0, seed=9)
g = f.g
fine, mid, wide = f.fbm(0.012, 1, 3), f.fbm(0.09, 2, 4), f.fbm(0.8, 3, 4)
trowel = f.fbm(0.22, 4, 3, (1.8, 0.7))
h = 0.0045 * wide + 0.0016 * trowel + 0.0005 * fine

seeds = np.stack([g.uniform(0, f.L, 26), g.uniform(0, f.H, 26)], -1)
warp = 0.09 * f.fbm(0.4, 5, 5), 0.09 * f.fbm(0.4, 6, 5)
who, d = f.cells(seeds, 1.0, warp, 0.0005)
open_ = smooth(-0.15, 0.55, f.fbm(0.5, 7, 3))
crack = (1 - smooth(0.0006, 0.0030, d)) * open_
h = h - 0.005 * crack + (g.uniform(-0.003, 0.003, 26)[who]) * smooth(0.0, 0.05, d) * open_

top = f.fbm(0.20, 8, 5) + 0.55 * f.noise(1.3, 9) + 0.25 * crack
flake = smooth(1.02, 1.035, top)
lip = smooth(0.92, 1.02, top) - flake
h = h - 0.0065 * flake + 0.0012 * lip + flake * (0.0018 * f.fbm(0.02, 10, 3) + 0.0012 * mid)
sc, sr = look('plaster_white', f.x, f.y, 3.0 / 4.7619)
sg, _ = look('plaster_grey', f.x + 0.7, f.y + 0.4, 3.0 / 4.7619)
lum = lambda c: c.mean(-1, keepdims=True) / c.mean()
col = np.array([0.560, 0.535, 0.480]) * (0.55 + 0.45 * lum(sc)) * (0.72 + 0.28 * lum(sg)) * (1 + 0.07 * mid + 0.06 * trowel)[..., None]
under = np.array([0.300, 0.265, 0.210]) * (1 + 0.16 * f.fbm(0.02, 11, 3) + 0.14 * mid)[..., None]
col = col * (1 - flake[..., None]) + under * flake[..., None]
col = col * (1 - 0.22 * lip[..., None]) * (1 - 0.62 * crack[..., None])
run = smooth(0.1, 1.1, f.fbm(0.12, 12, 3, (0.45, 5.0)) + 0.55 * f.noise(0.9, 13)) * 0.34
col = col * (1 - run[..., None] * np.array([0.75, 0.82, 0.95]))
damp = smooth(0.35, 1.0, f.fbm(0.7, 14, 5)) * 0.36
col = col * (1 - damp[..., None] * np.array([0.72, 0.62, 0.85]))
rough = np.clip(0.86 + 0.06 * mid + 0.05 * flake - 0.06 * damp, 0.6, 1)
h, col, rough = hf.scars(f, h, col, rough, 30, 0.014, 31, np.array([0.36, 0.31, 0.24]))
h, col, rough = hf.scars(f, h, col, rough, 6, 0.036, 32, np.array([0.33, 0.24, 0.17]))
hf.write('mason_plaster', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.03), strength=1.25)
if __name__ == '__main__':
    hf.shade('mason_plaster', hf.RAW.parent / 'look' / 'mason_plaster.jpg')
