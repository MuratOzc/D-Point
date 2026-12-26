import numpy as np
from pathlib import Path
from PIL import Image

N, M = 1024, 3.4
OUT = Path(__file__).parents[2] / 'public/assets/houses'
rng = np.random.default_rng(7)
x, y = np.meshgrid((np.arange(N) + 0.5) / N * M, (N - np.arange(N) - 0.5) / N * M)

def noise(cells, sx=1.0):
    """Smooth noise that repeats at the edges; `cells` per width."""
    cx, cy = max(1, int(cells * sx)), cells
    g = rng.random((cy, cx)).astype(np.float32)
    g = np.pad(g, 2, mode='wrap')
    im = Image.fromarray(g, 'F').resize((int(N * (cx + 4) / cx), int(N * (cy + 4) / cy)), Image.BICUBIC)
    a = np.asarray(im); ox, oy = int(2 * N / cx), int(2 * N / cy)
    return a[oy:oy + N, ox:ox + N]

def cloud(cells, n=5, sx=1.0):
    s = sum(noise(min(N, cells * 2 ** i), sx) * 0.5 ** i for i in range(n))
    return (s - s.min()) / (s.max() - s.min())

def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def box(u, lo, hi, soft=0.006):
    return step(lo - soft, lo, u) * (1 - step(hi, hi + soft, u))

P = M / 12
px, row = (x / P) % 1 - 0.5, np.floor(y / (P * 1.25))
py = (y / (P * 1.25)) % 1 - 0.5
px = np.where(row % 2 == 0, px, (px + 1) % 1 - 0.5)
ax = np.abs(px)
oval = lambda cx, cy, l, w: ((ax - cx) / l) ** 2 + ((py - cy) / w) ** 2
curl = lambda cx, cy, r, w: 1 + (np.abs(np.hypot(ax - cx, py - cy) - r) - w) / w
flower = np.minimum.reduce([oval(0, 0.10, 0.075, 0.15), np.where(py < 0.09, curl(0.13, 0.05, 0.085, 0.022), 9), oval(0.215, 0.09, 0.03, 0.03), oval(0, -0.12, 0.13, 0.022), oval(0, -0.21, 0.04, 0.05), oval(0, 0.31, 0.025, 0.025)])
print_ = 1 - step(0.75, 1.1, flower)
lattice = np.abs(ax + np.abs(py) * 0.9 - 0.46)
print_ = np.maximum(print_, 0.6 * (1 - step(0.008, 0.02, lattice)))
stripe = 0.5 + 0.5 * np.cos(2 * np.pi * x / P)

paper = 0.735 + 0.035 * stripe - 0.15 * print_ * (0.7 + 0.5 * cloud(24, 3))
paper += 0.03 * (cloud(160, 2) - 0.5)
c = np.stack([paper] * 3, -1)
h = 0.3 * print_
rough = np.full((N, N), 0.93)

old = cloud(3, 6)
c *= (1 - 0.20 * step(0.45, 0.85, old))[..., None] * np.stack([np.ones_like(old), 1 - 0.05 * old, 1 - 0.16 * old], -1)
damp = cloud(4, 6, 1.5) + 0.35 * step(2.0, 3.4, y) - 0.08
ring = step(0.80, 0.86, damp) - 0.75 * step(0.86, 0.98, damp)
c *= 1 - ring[..., None] * np.array([0.22, 0.33, 0.48])
seam = np.minimum((x % (M / 6)), M / 6 - (x % (M / 6)))
c *= (1 - 0.16 * (1 - step(0.001, 0.005, seam)))[..., None]

tear = cloud(5, 6, 0.8) + 0.10 * (1 - step(0.0, 0.10, seam)) + 0.05 * step(2.2, 3.3, y)
gone, lip = step(0.79, 0.80, tear), step(0.765, 0.79, tear) * (1 - step(0.79, 0.80, tear))
plaster = (0.66 + 0.16 * (cloud(20, 5) - 0.5))[..., None] * np.array([1.0, 0.94, 0.84])
c = c * (1 - gone[..., None]) + plaster * gone[..., None]
c = c * (1 + 0.16 * lip[..., None])
h = h * (1 - gone) + 1.2 * lip - 1.6 * gone

Q = M / 5
qx = np.abs((x / Q) % 1 - 0.5) * Q
inset = np.minimum(Q / 2 - 0.075 - qx, np.minimum(y - 0.23, 0.80 - y))
panel = step(0, 0.018, inset) - 0.8 * step(0.030, 0.052, inset)
wood = 0.60 + 0.05 * (cloud(12, 4, 6) - 0.5) - 0.16 * box(inset, -0.002, 0.010) - 0.10 * box(inset, 0.026, 0.034)
wood = np.where(y < 0.14, 0.50 + 0.05 * (cloud(12, 4) - 0.5), wood)
wood -= 0.22 * box(y, 0.138, 0.146) + 0.24 * box(y, 0.868, 0.878)
wood *= 1 - 0.28 * (1 - step(0.0, 0.35, y)) * cloud(8, 4)
chip = step(0.80, 0.83, cloud(26, 4) + 0.10 * (1 - step(0.0, 0.3, y)))
wood_c = wood[..., None] * np.array([1.0, 0.98, 0.94]) * (1 - chip[..., None]) + chip[..., None] * np.array([0.36, 0.27, 0.19])
hw = -3.0 * panel + 3.0 * box(y, 0.88, 0.95) + 2.0 * (1 - step(0.135, 0.145, y)) - 0.8 * chip
low = 1 - step(0.949, 0.952, y)
c = c * (1 - low[..., None]) + wood_c * low[..., None]
c *= (1 - 0.35 * box(y, 0.952, 0.958, 0.01))[..., None]
h = h * (1 - low) + hw * low
rough = rough * (1 - low) + (0.62 + 0.25 * chip) * low

img = np.clip(c, 0, 1) * 255
Image.fromarray(img.astype(np.uint8), 'RGB').save(OUT / 'wallpaper.webp', quality=84, method=6)
gx, gy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0)
k = 0.22
n = np.stack([np.clip(0.5 - gx * k, 0, 1), np.clip(0.5 - gy * k, 0, 1), rough], -1)
Image.fromarray((n * 255).astype(np.uint8), 'RGB').resize((512, 512), Image.LANCZOS).save(OUT / 'wallpaper_n.webp', quality=88, method=6)
