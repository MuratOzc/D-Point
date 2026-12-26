"""Sheet mason_stone: 2.5 x 2.5 m of dry stone wall, warm grey, moss in the joints. python art/props/walls/sheet_stone.py"""
import numpy as np

import hf
from hf import look, smooth

f = hf.Field(2.5, 2.5, seed=11)
g = f.g
rows, seeds = [], []
y, heights = 0.0, []
while y < f.H - 0.05:
    t = g.uniform(0.115, 0.215)
    heights.append(t)
    y += t
heights = np.array(heights) * f.H / sum(heights)
y = 0.0
for t in heights:
    x, first = g.uniform(0, 0.3), None
    widths = []
    while sum(widths) < f.L - 0.12:
        widths.append(t * g.uniform(0.95, 2.5))
    widths = np.array(widths) * f.L / sum(widths)
    for w in widths:
        cx = x + w / 2
        if w > 0.2 and g.uniform() < 0.2:
            seeds += [(cx + g.uniform(-0.02, 0.02), y + t * 0.24), (cx + g.uniform(-0.02, 0.02), y + t * 0.78)]
        else:
            seeds.append((cx, y + t * g.uniform(0.34, 0.66)))
        x += w
    y += t
seeds = np.array(seeds)
k = len(seeds)
warp = 0.016 * f.fbm(0.16, 3, 4) + 0.007 * f.fbm(0.035, 5, 3), 0.011 * f.fbm(0.16, 4, 4) + 0.006 * f.fbm(0.035, 6, 3)
who, d = f.cells(seeds, 0.62, warp)
dx, dy = f.x - seeds[who, 0], f.y - seeds[who, 1]
dx, dy = dx - np.round(dx / f.L) * f.L, dy - np.round(dy / f.H) * f.H
pick = lambda a, b: g.uniform(a, b, k)[who].astype(np.float32)

gap, r = pick(-0.001, 0.003) + 0.003 * f.fbm(0.09, 7, 2), pick(0.005, 0.017)
t = np.clip((d - gap) / r, 0, 1)
bulge = np.sqrt(1 - (1 - t) ** 2)
rock = f.fbm(0.11, 21, 5)
fine = f.fbm(0.018, 22, 4)
h = -0.045 * (1 - bulge) + pick(-0.026, 0.013) + dx * pick(-0.11, 0.11) + dy * pick(-0.16, 0.16)
for i in range(3):
    a = pick(0, 6.283)
    h = np.minimum(h, 0.012 + pick(0.0, 0.03) - (np.cos(a) * dx + np.sin(a) * dy) * pick(0.1, 0.42) + 0.005 * fine)
h = h + 0.0075 * rock + 0.0022 * fine
deep = f.fbm(0.05, 31, 4)
floor = -0.044 + 0.02 * deep + 0.012 * f.fbm(0.3, 32, 2)
inside = smooth(0.0, 0.007, d - gap)
h = np.maximum(h * inside + floor * (1 - inside), floor)

ox, oy, turn = pick(0, 9), pick(0, 9), pick(0, 6.283)
c, s = np.cos(turn), np.sin(turn)
col, rough = look('stone', ox + c * dx - s * dy, oy + s * dx + c * dy, 0.72)
lum = col.mean(-1, keepdims=True)
detail = (lum[..., 0] - f.blur(lum[..., 0], 0.03)) / (lum[..., 0].std() * 2)
h = h + 0.0022 * np.clip(detail, -1.5, 1.5) * inside
grey = np.array([0.255, 0.238, 0.205])
base = grey * (pick(0.55, 1.35) ** 1.0)[..., None]
warm = pick(-1, 1)[..., None]
base = base * (1 + warm * np.array([0.10, 0.01, -0.13]))
col = base * (0.35 + 0.65 * col / col.mean((0, 1)))
edge = f.curve(h, 0.012)
col = col * (1 + 0.45 * np.clip(edge, 0, 1) - 0.35 * np.clip(-edge, 0, 1))[..., None]

lichen = smooth(0.62, 0.8, f.fbm(0.07, 41, 3) + 0.35 * f.noise(0.5, 42)) * inside * smooth(-0.03, 0.0, h)
col = col * (1 - 0.6 * lichen[..., None]) + np.array([0.36, 0.37, 0.29]) * 0.6 * lichen[..., None]
rust = smooth(0.75, 0.95, f.fbm(0.045, 43, 3) + 0.3 * f.noise(0.4, 44)) * inside
col = col * (1 - 0.5 * rust[..., None]) + np.array([0.33, 0.20, 0.07]) * 0.5 * rust[..., None]

soil = 1 - smooth(-0.012, 0.004, h - floor - 0.004)
col = col * (1 - soil[..., None]) + (np.array([0.075, 0.062, 0.044]) * (1 + 0.5 * deep + 0.4 * fine)[..., None]) * soil[..., None]
up = f.slope(f.blur(h, 0.006))[1]
shelf = smooth(0.25, 1.1, -up) * smooth(-0.062, -0.02, h)
moss = np.clip(smooth(0.05, 0.75, 0.9 * shelf + 0.5 * soil + 0.6 * f.fbm(0.3, 51, 4) - 0.42), 0, 1) * smooth(-0.35, 0.35, f.fbm(0.012, 52, 2) + 0.35)
green = np.array([0.070, 0.082, 0.022]) * (1 + 0.55 * f.fbm(0.02, 53, 3) + 0.25 * f.noise(0.2, 54))[..., None]
col = col * (1 - 0.9 * moss[..., None]) + green * 0.9 * moss[..., None]
h = h + 0.006 * moss * (0.6 + 0.7 * np.abs(f.fbm(0.012, 55, 2)))
rough = np.clip(0.82 + 0.1 * (rough - rough.mean()) / rough.std() * 0.5 + 0.12 * moss + 0.08 * soil, 0.55, 1)
h, col, rough = hf.scars(f, h, col, rough, 7, 0.022, 61)
ao = f.occlusion(h, 0.13)
hf.write('mason_stone', f, h, np.clip(col, 0, 1), rough, ao=ao)
if __name__ == '__main__':
    hf.shade('mason_stone', hf.RAW.parent / 'look' / 'mason_stone.jpg')
    print(k, 'stones', h.min(), h.max())
