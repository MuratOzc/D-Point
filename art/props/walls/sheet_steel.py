"""Sheet mason_steel: 2 x 2 m of painted bridge steel gone rusty. Up to 0.25 m a riveted strip for bars, 0.30 to 1.55 m a girder plate with seams, above it plain plate. python art/props/walls/sheet_steel.py"""
import numpy as np

import hf
from hf import smooth

f = hf.Field(2.0, 2.0, n=1024, seed=61)
fine, mid, wide = f.fbm(0.012, 1, 3), f.fbm(0.07, 2, 4), f.fbm(0.6, 3, 4)
h = 0.0004 * fine + 0.0008 * wide
edge = np.full_like(h, 9.0)


def rivets(xs, ys, r=0.017):
    global h, edge
    for y in ys:
        dx = (f.x - xs[0] + xs[1] / 2) % xs[1] - xs[1] / 2
        d = np.hypot(dx, f.y - y)
        h = h + 0.010 * np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))
        edge = np.minimum(edge, np.abs(d - r))


rivets((0.05, 0.1), (0.045, 0.205))
rivets((0.05, 0.1), (0.35, 0.42, 1.43, 1.50))
plate = (f.y > 0.30) & (f.y < 1.55)
for x in (0.0, 1.0):
    dx = (f.x - x + 1) % 2 - 1
    on = plate & (np.abs(dx) < 0.075)
    h = h + 0.008 * on
    edge = np.where(plate, np.minimum(edge, np.abs(np.abs(dx) - 0.075)), edge)
    for k in np.arange(0.50, 1.40, 0.1):
        for s in (-0.04, 0.04):
            d = np.hypot(dx - s, f.y - k)
            h = h + 0.010 * np.sqrt(np.clip(1 - (d / 0.017) ** 2, 0, 1))
            edge = np.minimum(edge, np.abs(d - 0.017))
for y in (0.0, 0.25, 0.30, 1.55, 2.0):
    edge = np.minimum(edge, np.abs(f.y - y))
rust = smooth(0.25, 1.05, 0.75 * f.fbm(0.10, 5, 5) + 0.15 * f.noise(0.8, 6) + 0.45 * np.exp(-edge / 0.010) + 0.12 * fine) * 0.85
run = smooth(0.2, 1.2, f.fbm(0.05, 7, 3, (0.5, 7.0)) + 0.7 * wide) * 0.6
h = h - 0.0009 * rust + 0.0007 * rust * fine
paint = np.array([0.098, 0.116, 0.098]) * (1 + 0.10 * mid + 0.10 * wide)[..., None]
old = np.array([0.112, 0.062, 0.038]) * (1 + 0.28 * fine + 0.25 * mid)[..., None]
col = paint * (1 - rust[..., None]) + old * rust[..., None]
col = col * (1 - run[..., None]) + np.array([0.095, 0.066, 0.045]) * run[..., None]
rough = np.clip(0.55 + 0.35 * rust + 0.1 * run + 0.04 * mid, 0.4, 0.95)
h, col, rough = hf.scars(f, h, col, rough, 10, 0.012, 31, np.array([0.20, 0.18, 0.16]))
hf.write('mason_steel', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.03), size=(512, 512))
if __name__ == '__main__':
    hf.shade('mason_steel', hf.RAW.parent / 'look' / 'mason_steel.jpg')
