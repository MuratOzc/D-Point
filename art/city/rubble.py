"""python -I art/city/rubble.py OUT_DIR: tileable brick rubble, 4 m a side, as <OUT_DIR>/city_rubble_{c,n,h}.webp."""
import sys
import numpy as np
from PIL import Image

N, SIZE = 1024, 4.0
px = SIZE / N
rng = np.random.default_rng(11)


def noise(cells, seed):
    g = np.random.default_rng(seed).random((cells, cells))
    t = np.arange(N) / N * cells
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    a, b = i % cells, (i + 1) % cells
    top = g[np.ix_(a, a)] * (1 - f) + g[np.ix_(a, b)] * f
    low = g[np.ix_(b, a)] * (1 - f) + g[np.ix_(b, b)] * f
    return top * (1 - f[:, None]) + low * f[:, None]


fine = noise(512, 1) * 0.4 + noise(256, 2) * 0.35 + noise(128, 3) * 0.25
broad = noise(6, 4) * 0.6 + noise(13, 5) * 0.4
height = broad * 0.05 + noise(40, 6) * 0.014 + fine * 0.012
dust = np.array([0.46, 0.40, 0.345])
col = dust * (0.72 + 0.42 * fine[..., None]) * (0.84 + 0.3 * noise(20, 7)[..., None])
col = col * (1 - 0.35 * np.clip(noise(9, 8) * 1.8 - 0.9, 0, 1)[..., None] * np.array([0.4, 0.7, 0.8]))

BRICK = [(0.50, 0.235, 0.165), (0.56, 0.29, 0.20), (0.43, 0.20, 0.155), (0.60, 0.36, 0.26), (0.36, 0.19, 0.16)]
PALE = [(0.66, 0.61, 0.53), (0.60, 0.53, 0.43), (0.56, 0.55, 0.52), (0.62, 0.57, 0.44)]
DARK = [(0.21, 0.20, 0.20), (0.27, 0.26, 0.27), (0.17, 0.14, 0.12)]


def piece(w, d, t, colour, rough, seat):
    global height, col
    r = int(np.ceil(np.hypot(w, d) / 2 / px)) + 2
    cx, cy, a = rng.integers(0, N), rng.integers(0, N), rng.random() * np.pi
    y, x = np.mgrid[-r:r + 1, -r:r + 1]
    u, v = (x * np.cos(a) + y * np.sin(a)) * px, (-x * np.sin(a) + y * np.cos(a)) * px
    wob = rough * (fine[(y + cy) % N, (x + cx) % N] - 0.5)
    k = rng.random(4) * 0.12
    eu, ev = np.abs(u) / (w / 2) + wob + k[0] * v / d, np.abs(v) / (d / 2) + wob + k[1] * u / w
    cut = u * np.cos(k[2] * 50) + v * np.sin(k[2] * 50)
    m = (eu < 1) & (ev < 1) & (cut < max(w, d) * (0.32 + 2 * k[3]))
    if not m.any():
        return
    iy, ix = (y + cy) % N, (x + cx) % N
    tilt = rng.normal(0, 0.16, 2)
    edge = np.clip(np.minimum(1 - eu, 1 - ev) * min(w, d) / 2 / 0.007, 0, 1)
    top = np.median(height[iy[m], ix[m]]) + t * seat + tilt[0] * u + tilt[1] * v - (1 - edge) * 0.007 + (fine[iy, ix] - 0.5) * 0.004
    on = m & (top > height[iy, ix])
    c = np.array(colour) * rng.uniform(0.82, 1.14)
    tone = (0.84 + 0.32 * fine[iy, ix])[..., None] * c
    grime = np.clip(noise_dust[iy, ix] * 1.8 - 0.42, 0.1, 0.82)[..., None]
    tone = tone * (1 - grime) + dust * 0.95 * grime
    col[iy[on], ix[on]] = tone[on]
    height[iy[on], ix[on]] = top[on]


noise_dust = noise(60, 9) * 0.5 + noise(150, 10) * 0.5
pick = lambda s: s[rng.integers(0, len(s))]
for _ in range(5200):
    s = rng.uniform(0.018, 0.06)
    piece(s, s * rng.uniform(0.5, 1), s * 0.5, pick(BRICK if rng.random() < 0.55 else PALE if rng.random() < 0.75 else DARK), 0.5, 0.6)
for _ in range(620):
    whole = rng.random() < 0.38
    piece(0.24 if whole else rng.uniform(0.08, 0.18), 0.115, 0.06, pick(BRICK), 0.16, rng.uniform(0.35, 0.95))
for _ in range(34):
    s = rng.uniform(0.2, 0.42)
    piece(s, s * rng.uniform(0.5, 0.9), 0.05, pick(PALE), 0.3, 0.6)
for _ in range(80):
    piece(rng.uniform(0.1, 0.24), rng.uniform(0.08, 0.16), 0.012, pick(DARK), 0.12, 1.4)
for _ in range(22):
    piece(rng.uniform(0.4, 0.95), rng.uniform(0.03, 0.07), 0.04, (0.25, 0.19, 0.14), 0.1, 0.9)
for _ in range(1500):
    s = rng.uniform(0.012, 0.035)
    piece(s, s * 0.8, s * 0.5, pick(BRICK if rng.random() < 0.5 else PALE), 0.5, 0.6)


def blur(a, k):
    f = np.fft.fft2(a)
    q = np.fft.fftfreq(N)
    g = np.exp(-2 * (np.pi * k) ** 2 * (q[:, None] ** 2 + q[None, :] ** 2))
    return np.real(np.fft.ifft2(f * g))


hollow = np.clip((blur(height, 9) - height) / 0.03, -0.4, 1) * 0.34 + np.clip((blur(height, 2.5) - height) / 0.012, 0, 1) * 0.28
col *= (1 - hollow)[..., None]
dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px)
dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * px)
n = np.stack([-dx, dy, np.ones_like(dx) * 1.15], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
h = height - blur(height, 60)
lo, hi = np.percentile(h, [1, 99])
out = sys.argv[1]
save = lambda a, s, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).convert('RGB').save(f'{out}/city_rubble_{s}.webp', quality=q, method=6)
save(col, 'c', 84)
save(n * 0.5 + 0.5, 'n', 88)
save(np.clip((h - lo) / (hi - lo), 0, 1), 'h', 80)
print('mean', (col.mean((0, 1)) ** 2.2).round(3))
