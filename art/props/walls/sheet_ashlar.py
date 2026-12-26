"""Sheet mason_ashlar: 3.6 x 3.6 m of dressed blocks with rough faces and chiselled margins, water-stained. python art/props/walls/sheet_ashlar.py"""
import json

import numpy as np

import hf
from hf import look, smooth

f = hf.Field(3.6, 3.6, seed=41)
g = f.g
ROWS = 8
T = f.H / ROWS
wx, wy = 0.002 * f.fbm(0.3, 3, 3) + 0.0010 * f.fbm(0.03, 5, 3), 0.002 * f.fbm(0.4, 4, 3) + 0.0010 * f.fbm(0.03, 6, 3)
yy = np.mod(f.y + wy, f.H)
r = np.minimum((yy / T).astype(int), ROWS - 1)
who, dx, w = np.zeros(f.x.shape, int), np.zeros_like(f.x), np.zeros_like(f.x)
blocks, N, last = [], 0, None
for i in range(ROWS):
    n = [4, 5, 4, 5][i % 4]
    size = np.array([1.0, 0.72, 1.12, 0.84, 0.95])[:n] * g.uniform(0.92, 1.08, n)
    size = g.permutation(size) * f.L / size.sum()
    best = None
    for _ in range(60):
        o = g.uniform(0, f.L)
        cuts = np.mod(o + np.cumsum(size), f.L)
        gap = 1.0 if last is None else np.abs((cuts[:, None] - last[None] + f.L / 2) % f.L - f.L / 2).min()
        if best is None or gap > best[0]:
            best = gap, o, cuts
    _, o, last = best
    x = np.mod(f.x + wx - o, f.L)
    e = np.concatenate([[0], np.cumsum(size)])
    k = np.clip(np.searchsorted(e, x, side='right') - 1, 0, n - 1)
    m = r == i
    who[m], w[m] = (N + k)[m], size[k][m]
    dx[m] = (x - (e[k] + size[k] / 2))[m]
    blocks += [(float((o + e[j]) % f.L), i * T, float(size[j]), T) for j in range(n)]
    N += n
dy = yy - (r + 0.5) * T
pick = lambda a, b: g.uniform(a, b, N)[who].astype(np.float32)
flag = lambda q: (g.uniform(0, 1, N) < q)[who]

fine, mid, wide = f.fbm(0.012, 11, 4), f.fbm(0.06, 12, 4), f.fbm(0.8, 13, 4)
ex, ey = w / 2 - 0.0045 - np.abs(dx), T / 2 - 0.0045 - np.abs(dy)
rr = 0.010
d = np.where((ex < rr) & (ey < rr), rr - np.hypot(rr - ex, rr - ey), np.minimum(ex, ey)) - 0.0022 * np.clip(mid + 0.1, 0, None) - 0.001 * np.clip(fine, 0, None)
corner = np.zeros_like(d)
for sx in (-1, 1):
    for sy in (-1, 1):
        corner = np.maximum(corner, smooth(0, 0.03, flag(0.16) * pick(0.02, 0.075) * (1 + 0.6 * mid) - (w / 2 - sx * dx) - (T / 2 - sy * dy)))
inside = smooth(-0.0005, 0.003, d)
margin = smooth(0.030, 0.042, d + 0.006 * mid)
lump = 0.016 * f.fbm(0.16, 14, 5) + 0.010 * np.abs(f.fbm(0.09, 15, 4)) + 0.0022 * fine
for i in range(3):
    a = pick(0, 6.283)
    lump = np.minimum(lump, 0.012 + pick(0.0, 0.02) - (np.cos(a) * dx + np.sin(a) * dy) * pick(0.0, 0.10))
strokes = 0.0011 * f.fbm(0.012, 16, 2, (0.4, 3.5))
face = pick(-0.003, 0.003) + strokes + 0.0006 * fine + margin * (0.010 + lump)
face = face - corner * 0.022 - 0.004 * (1 - smooth(0, 0.010, d))
bed = -0.012 + 0.0025 * fine - 0.006 * smooth(0, 0.8, f.fbm(0.3, 17, 3))
h = bed * (1 - inside) + face * inside
seeds = np.stack([g.uniform(0, f.L, 9), g.uniform(0, f.H, 9)], -1)
_, dc = f.cells(seeds, 1.0, (0.15 * f.fbm(0.5, 18, 5), 0.15 * f.fbm(0.5, 19, 5)), 0.0005)
crack = (1 - smooth(0.0006, 0.0032, dc)) * smooth(0.15, 0.6, f.fbm(0.6, 20, 3))
h = h - 0.006 * crack

sc, sr = look('stone', f.x + pick(0, 9), f.y + pick(0, 9), 0.8)
grain = 0.45 + 0.55 * sc.mean(-1, keepdims=True) / sc.mean()
tones = np.array([[0.46, 0.43, 0.375], [0.42, 0.395, 0.35], [0.50, 0.465, 0.40], [0.38, 0.365, 0.335], [0.47, 0.425, 0.35]])
col = tones[g.integers(0, 5, N)][who] * pick(0.86, 1.12)[..., None] * grain * (1 + 0.07 * mid + 0.05 * fine + 0.10 * (margin * lump / 0.02 - 0.3))[..., None]
fresh = corner[..., None] * 0.8
col = col * (1 - fresh) + np.array([0.56, 0.52, 0.44]) * (1 + 0.1 * fine)[..., None] * fresh
lime = np.array([0.36, 0.335, 0.285]) * (1 + 0.15 * fine + 0.15 * mid)[..., None]
col = col * inside[..., None] + lime * (1 - inside)[..., None]
col = col * (1 - 0.6 * crack[..., None])
under = np.clip(smooth(-0.42, -0.5, dy / T) * 0.35, 0, 1)
col = col * (1 - under[..., None])
wet = smooth(0.0, 1.0, f.fbm(0.13, 21, 3, (0.35, 7)) + 0.6 * f.noise(1.0, 22)) * 0.50
col = col * (1 - wet[..., None] * np.array([0.78, 0.80, 0.86]))
soot = smooth(-0.1, 1.0, wide) * 0.30
col = col * (1 - soot[..., None] * np.array([0.85, 0.88, 0.92]))
salt = smooth(0.75, 1.25, f.fbm(0.07, 23, 3, (0.5, 5)) + 0.6 * f.noise(0.7, 24)) * 0.35
col = col * (1 - salt[..., None]) + np.array([0.60, 0.58, 0.54]) * salt[..., None]
lichen = smooth(0.95, 1.10, f.fbm(0.05, 25, 4) + 0.75 * f.noise(0.9, 26)) * 0.2
col = col * (1 - lichen[..., None]) + np.array([0.40, 0.33, 0.13]) * lichen[..., None]
moss = smooth(0.55, 1.0, f.fbm(0.22, 27, 4) + 0.45 * f.noise(1.0, 28) + 0.45 * (1 - inside)) * smooth(-0.3, 0.3, fine + 0.2) * 0.75
col = col * (1 - moss[..., None]) + np.array([0.082, 0.090, 0.036]) * moss[..., None]
rough = np.clip(0.88 + 0.06 * mid - 0.03 * (sr - sr.mean()) / sr.std(), 0.6, 1)
h, col, rough = hf.scars(f, h, col, rough, 9, 0.024, 31, np.array([0.55, 0.51, 0.44]))
hf.write('mason_ashlar', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.05) * (0.75 + 0.25 * f.occlusion(h, 0.15)))
(hf.RAW / 'ashlar.json').write_text(json.dumps([b for b in blocks if b[0] + b[2] < f.L]))
if __name__ == '__main__':
    hf.shade('mason_ashlar', hf.RAW.parent / 'look' / 'mason_ashlar.jpg')
