"""Sheet mason_snow: 3 x 3 m of old wind-packed snow. python art/props/walls/sheet_snow.py"""
import numpy as np

import hf
from hf import smooth

f = hf.Field(3.0, 3.0, n=1024, seed=51)
fine, mid, wide = f.fbm(0.012, 1, 3), f.fbm(0.09, 2, 4, (2.2, 0.7)), f.fbm(0.7, 3, 4)
h = 0.020 * wide + 0.007 * mid + 0.0010 * fine
dirt = smooth(0.7, 1.6, f.fbm(0.02, 4, 2) + 0.4 * wide)
col = np.array([0.80, 0.83, 0.87]) * (1 + 0.05 * wide + 0.03 * mid)[..., None] * (1 - 0.25 * dirt)[..., None]
hf.write('mason_snow', f, h, np.clip(col, 0, 0.95), np.clip(0.72 + 0.1 * mid, 0.5, 0.95), ao=f.occlusion(h, 0.1), size=(512, 512))
