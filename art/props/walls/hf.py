"""Wall faces as height fields that repeat in both directions: relief, colour, roughness and occlusion of 2 to 3 m of masonry, written as a sheet for the game.
Runs in plain Python (numpy, scipy, cv2). u runs right, v up; arrays are [row from the top][column]."""
import json
import math
import os
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[3]
ENV = Path(__file__).resolve().parents[2] / '_work/library/out/env/_textures'
RAW = Path(__file__).resolve().parents[2] / '_work/walls/raw'
OUT = ROOT / 'public' / 'assets' / 'props'
FINE = 1024 if os.environ.get('DRAFT') else 2048
_tex = {}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexlin(h):
    return lin(np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255)


def source(name, px=1024):
    """Colour (linear), roughness and tile size in metres of a finished texture set."""
    if (name, px) not in _tex:
        d = ENV / name
        s = json.loads((d / 'set.json').read_text())
        read = lambda k: cv2.resize(cv2.imread(str(d / s['maps'][k]), cv2.IMREAD_COLOR), (px, px), interpolation=cv2.INTER_AREA)[..., ::-1].astype(np.float32) / 255
        _tex[name, px] = lin(read('BaseColor')).astype(np.float32), read('ORM')[..., 1], s['tile_m']
    return _tex[name, px]


def look(name, x, y, scale=1.0, px=1024):
    """Samples a texture set at metres (x, y). Returns colour and roughness."""
    c, r, t = source(name, px)
    n = c.shape[0]
    if np.ndim(x) == 1:
        k = -len(x) % 1000
        a, b = look(name, np.pad(x, (0, k)).reshape(-1, 1000), np.pad(np.broadcast_to(y, np.shape(x)), (0, k)).reshape(-1, 1000), scale, px)
        return a.reshape(-1, 3)[:len(x)], b.ravel()[:len(x)]
    mx = np.mod(x / (t * scale) * n, n).astype(np.float32)
    my = np.mod(-y / (t * scale) * n, n).astype(np.float32)
    pad = lambda a: np.pad(a, ((0, 2), (0, 2)) + ((0, 0),) * (a.ndim - 2), mode='wrap')
    return cv2.remap(pad(c), mx, my, cv2.INTER_LINEAR), cv2.remap(pad(r), mx, my, cv2.INTER_LINEAR)


class Field:
    """Canvas of L x H metres at n x m pixels."""

    def __init__(self, L, H, n=0, seed=1):
        n = n or FINE
        self.L, self.H, self.n, self.m, self.s = L, H, n, round(n * H / L), n / L
        self.g = np.random.default_rng(seed)
        self.x, self.y = np.meshgrid((np.arange(self.n) + 0.5) / self.s, H - (np.arange(self.m) + 0.5) / self.s)

    def noise(self, size, seed=0, stretch=(1, 1)):
        """Smooth noise that repeats with the canvas, about -1..1, `size` metres wide."""
        g = np.random.default_rng(int(seed) * 7919 + 13)
        a = g.standard_normal((self.m, self.n)).astype(np.float32)
        a = gaussian_filter(a, (size * self.s * 0.35 * stretch[1], size * self.s * 0.35 * stretch[0]), mode='wrap')
        return a / (a.std() * 2 + 1e-9)

    def fbm(self, size, seed=0, octaves=4, stretch=(1, 1)):
        return sum(self.noise(size / 2 ** o, seed + o * 31, stretch) / 2 ** o for o in range(octaves)) / (2 - 2 ** (1 - octaves))

    def blur(self, a, metres):
        return gaussian_filter(a, metres * self.s, mode='wrap')

    def slope(self, h):
        return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * self.s / 2, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * self.s / 2

    def normal(self, h, strength=1.0):
        dx, dy = self.slope(h)
        n = np.stack([-dx * strength, -dy * strength, np.ones_like(h)], -1)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)

    def occlusion(self, h, reach=0.12, dirs=12):
        """How much of the sky a point sees, from the horizon in every direction."""
        k = max(1, round(self.n / 1024))
        q = cv2.resize(h, (self.n // k, self.m // k), interpolation=cv2.INTER_AREA)
        s, out = self.s / k, 0
        steps = np.unique(np.round(np.geomspace(1, reach * s, 8)).astype(int))
        for i in range(dirs):
            a, up = 2 * math.pi * (i + 0.5) / dirs, np.zeros_like(q)
            for d in steps:
                sx, sy = round(math.cos(a) * d), round(math.sin(a) * d)
                l = math.hypot(sx, sy) / s
                if l:
                    up = np.maximum(up, (np.roll(q, (sy, sx), (0, 1)) - q) / l)
            out = out + 1 - up ** 2 / (1 + up ** 2)
        return cv2.resize((out / dirs).astype(np.float32), (self.n, self.m), interpolation=cv2.INTER_LINEAR)

    def curve(self, h, size):
        """Positive on edges that stick out, negative in cracks, about -1..1."""
        return np.clip((h - self.blur(h, size)) / (size * 0.35), -1, 1)

    def cells(self, seeds, squash, warp, w=0.007):
        """Irregular stones around seed points: number of the stone and distance to its joint in metres, with rounded corners."""
        k = 7
        pts = np.concatenate([seeds + [i * self.L, j * self.H] for i in (0, -1, 1) for j in (0, -1, 1)])
        tree = cKDTree(pts * [squash, 1])
        p = np.stack([(self.x + warp[0]) * squash, self.y + warp[1]], -1).reshape(-1, 2)
        d, i = tree.query(p, k=k, workers=8)
        q = pts * [squash, 1]
        first = q[i[:, 0]]
        gap = np.stack([(d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(q[i[:, j]] - first, axis=1)) for j in range(1, k)])
        edge = -w * np.log(np.exp(-gap / w).sum(0) + 1e-30)
        return (i[:, 0] % len(seeds)).reshape(self.x.shape), edge.reshape(self.x.shape).astype(np.float32)

    def delta(self, cx, cy):
        """Offsets from points on the canvas, the short way round."""
        dx, dy = self.x - cx, self.y - cy
        return dx - np.round(dx / self.L) * self.L, dy - np.round(dy / self.H) * self.H


def scars(f, h, col, rough, n, size, seed, inner=None):
    """Bullet and splinter marks: a crater with a bright bruised rim."""
    g = np.random.default_rng(seed)
    dent, bruise = np.zeros_like(h), np.zeros_like(h)
    wob = f.fbm(0.03, seed + 5, 3)
    for _ in range(n):
        cx, cy, r = g.uniform(0, f.L), g.uniform(0, f.H), size * g.uniform(0.5, 1.4) * (1.8 if g.uniform() < 0.12 else 1)
        dx, dy = f.delta(cx, cy)
        d = np.hypot(dx, dy) / r * (1 + 0.28 * wob)
        dent = np.maximum(dent, r * 0.42 * (1 - smooth(0.25, 1, d)))
        bruise = np.maximum(bruise, (1 - smooth(0.85, 1.25, d)))
    h = h - dent
    pale = col * 0.45 + np.array([0.36, 0.33, 0.29]) * 0.6 if inner is None else inner
    b = bruise[..., None] * 0.85
    return h, col * (1 - b) + pale * b, rough * (1 - bruise * 0.1)


def write(name, f, h, col, rough, metal=None, ao=None, strength=1.0, size=(1024, 1024), at=None):
    """Colour + roughness and normal + metal + occlusion as the game wants them."""
    n = f.normal(h, strength)
    ao = f.occlusion(h) if ao is None else ao
    metal = np.zeros_like(h) if metal is None else metal
    small = lambda a: cv2.resize(a.astype(np.float32), size, interpolation=cv2.INTER_AREA)
    c, q = small(col), small(n)
    q /= np.linalg.norm(q, axis=-1, keepdims=True)
    a = np.dstack([srgb(c), np.clip(small(rough), 0.02, 1)])
    b = np.dstack([q[..., :2] * 0.5 + 0.5, small(metal), np.clip(small(ao), 0, 1)])
    RAW.mkdir(parents=True, exist_ok=True)
    for k, im in (('', a), ('_n', b)):
        cv2.imwrite(str(RAW / f'{name}{k}.png'), (np.clip(im, 0, 1)[..., [2, 1, 0, 3]] * 255 + 0.5).astype(np.uint8))
    np.savez_compressed(RAW / f'{name}.npz', h=small(h), L=f.L, H=f.H)


def shade(name, out, sun=(-0.5, 0.55, 0.65), tiles=1):
    """A quick lit picture of a sheet for the eye."""
    a = cv2.imread(str(RAW / f'{name}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    b = cv2.imread(str(RAW / f'{name}_n.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    c, x, y, ao = lin(a[..., [2, 1, 0]]), b[..., 2] * 2 - 1, b[..., 1] * 2 - 1, b[..., 3]
    z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
    s = np.array(sun) / np.linalg.norm(sun)
    d = np.clip(x * s[0] + y * s[1] + z * s[2], 0, 1)
    e = c * (d[..., None] * np.array([3.0, 2.8, 2.5]) + (0.55 + 0.35 * y + 0.2 * z)[..., None] * ao[..., None] * np.array([0.55, 0.65, 0.8]))
    e = srgb(e / (1 + 0.25 * e))
    e = np.tile(e, (tiles, tiles, 1))
    cv2.imwrite(str(out), (e[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
