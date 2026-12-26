"""python art/armour/skin.py <out.webp> [preview.png]: the detail maps of all vehicles, eight tiling grey pictures of 1024 px in one 4096 x 2048 sheet.
chip scratch grunge streak / cast plate mud rust. chip, grunge, streak and rust are ranked: a threshold t leaves 1 - t of the area."""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N = 1024
rng = np.random.default_rng(1944)
fx, fy = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.rfftfreq(N) * N, indexing='ij')


def band(lo, hi, slope=0.0, sx=1.0, sy=1.0):
    """Tiling noise between lo and hi cycles per picture, mean 0, deviation 1. sx, sy stretch it."""
    r = np.hypot(fx * sy, fy * sx) + 1e-9
    keep = np.clip((r - lo * 0.7) / (lo * 0.3 + 1e-9), 0, 1) * np.clip((hi * 1.3 - r) / (hi * 0.3), 0, 1) * r ** slope
    keep[0, 0] = 0
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N), dtype=np.float32)) * keep, s=(N, N))
    return a / a.std()


def rank(a):
    o = np.empty(a.size, np.float32)
    o[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size, dtype=np.float32)
    return o.reshape(a.shape)


def cells(count, seed, jitter=2.5):
    """Tiling Voronoi flakes with frayed borders: a random value per flake, and the distance to its centre in flake sizes."""
    r = np.random.default_rng(seed)
    pts = r.uniform(0, N, (count, 2))
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    at = np.stack([(y + band(20, 130, -0.5) * jitter) % N, (x + band(20, 130, -0.5) * jitter) % N], -1).reshape(-1, 2)
    d, i = cKDTree(pts, boxsize=N).query(at, workers=2)
    return r.uniform(-1.7, 1.7, count)[i].reshape(N, N), d.reshape(N, N) / np.sqrt(N * N / count)


def lines(count, long, spread, seed):
    r = np.random.default_rng(seed)
    im = Image.new('L', (N, N))
    d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y, a, l = r.uniform(0, N), r.uniform(0, N), r.normal(0, spread), long * r.uniform(0.2, 1) ** 2
        v, b = int(r.uniform(60, 255)), r.normal(0, 0.06)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                p = [(x + ox + np.cos(a + b * t) * l * t, y + oy + np.sin(a + b * t) * l * t) for t in np.linspace(0, 1, 6)]
                d.line(p, fill=v, width=1 + (v > 235))
    return np.asarray(im, np.float32) / 255


def unit(a, k=2.6):
    return np.clip(0.5 + a / (2 * k), 0, 1)


def make():
    cluster = band(2, 9, -1)
    small, _ = cells(16000, 3)
    large, _ = cells(2600, 4, 4)
    chip = rank(small * 0.42 + large * 0.34 + band(30, 150, -0.6) * 0.42 + cluster * 0.62)
    scratch = np.clip(gaussian_filter(lines(420, 170, 0.5, 1) + lines(240, 70, 3.0, 2) * 0.8, 0.6, mode='wrap') * 1.4, 0, 1)
    grunge = rank(band(2, 150, -1.35) + 0.22 * large + 0.12 * band(60, 200))
    run = band(26, 200, -0.7, sx=1, sy=26) + 0.7 * band(8, 60, -0.6, sx=1, sy=18)
    streak = rank(run + 0.5 * band(2, 9, -1))
    pits = np.clip(band(60, 160, -0.3) - 1.2, 0, 3)
    cast = unit(band(9, 40, -0.8) * 0.6 + band(50, 150, -0.7) * 0.75 - pits * 0.9)
    dents = np.clip(band(30, 110, -0.5) - 2.1, 0, 2)
    plate = unit(band(3, 11, -1) * 0.7 + band(110, 220) * 0.2 - dents * 0.8 - scratch * 0.5)
    clod, far = cells(5200, 5, 3)
    mud = rank(band(6, 60, -0.9) * 0.7 + clod * 0.3 - far * 1.1 + cluster * 0.45) * 0.8 + 0.2 * unit(band(90, 220, -0.3))
    rust = rank(band(8, 260, -0.75) + 0.35 * small + 0.4 * band(2, 8, -1))
    return [chip, scratch, grunge, streak, cast, plate, mud, rust]


tiles = [(np.clip(t, 0, 1) * 255 + 0.5).astype(np.uint8) for t in make()]
sheet = Image.fromarray(np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]))
sheet.save(sys.argv[1], quality=56, method=5)
if len(sys.argv) > 2:
    p = Image.new('L', (2048, 1024))
    for i, t in enumerate(tiles):
        p.paste(Image.fromarray(t[:512, :512]), (i % 4 * 512, i // 4 * 512))
    p.save(sys.argv[2])
