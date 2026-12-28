"""Dressed stone for houses and churches: sawn blocks in courses with thin joints, their faces cut out of the picture of the stone trim. python tools/art/ashlar.py, then python tools/art/repeats.py even 0.7 public/assets/houses/ashlar.webp"""
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT, N, M = 'public/assets/houses', 1024, 2.5
MEAN = (133, 115, 92)
COURSES = (0.36, 0.28, 0.32, 0.36, 0.26, 0.34, 0.30, 0.28)
JOINT = 0.007


def soft(g, size, shape=(N, N)):
    a = gaussian_filter(g.normal(size=shape), size, mode='wrap')
    return a / a.std()


def main():
    g = np.random.default_rng(41)
    face = np.asarray(Image.open(f'{OUT}/trim.webp').convert('RGB').resize((N // 2, N // 2), Image.LANCZOS)).astype(np.float32)
    face = np.tile(face / gaussian_filter(face, (40, 40, 0), mode='wrap'), (2, 2, 1))
    y, x = (np.mgrid[0:N, 0:N] + 0.5) * M / N
    crook = 0.0022 * soft(g, 9), 0.0022 * soft(g, 9)
    colour, near, lift, tilt = np.ones((N, N, 3), np.float32), np.full((N, N), 9.0), np.zeros((N, N)), np.zeros((N, N, 2))
    top = 0.0
    for k, h in enumerate(COURSES):
        cuts = np.cumsum(g.uniform(0.42, 0.86, 4 if k % 2 else 5))
        cuts = cuts / cuts[-1] * M + g.uniform(0, 0.4)
        for a, b in zip(cuts, np.append(cuts[1:], cuts[0] + M)):
            u = (x - a) % M
            here = (y >= top) & (y < top + h) & (u < b - a)
            d = np.minimum(np.minimum(u, b - a - u) + crook[0], np.minimum(y - top, top + h - y) + crook[1])
            near[here] = d[here]
            dy, dx = g.integers(0, N, 2)
            tone = 1 + g.normal(0, 0.055) + np.array([1, 0.2, -1]) * g.normal(0, 0.022)
            colour[here] = np.roll(face, (dy, dx), (0, 1))[here] * tone
            tilt[here] = g.normal(0, 0.012, 2)
            lift[here] = g.normal(0, 0.0012)
        top += h
    chip = np.clip(soft(g, 5) - 1.5, 0, 1) * np.exp(-np.maximum(near, 0) / 0.02) * 0.02
    edge = np.clip((near - chip - JOINT / 2) / 0.006, 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    grain, fleck = soft(g, 1.1), soft(g, 3)
    high = edge * (0.006 + lift) + 0.00035 * grain * edge + 0.0004 * fleck * edge
    shade = 0.64 + 0.36 * edge
    damp = 1 - 0.07 * np.clip(soft(g, (70, 22)), 0, 2)
    c = colour * (shade * damp)[..., None] * (1 + 0.02 * grain[..., None])
    c = c / c.mean((0, 1)) * MEAN
    Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(f'{OUT}/ashlar.webp', quality=82, method=6)
    cell = M / N
    gx, gy = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / (2 * cell), (np.roll(high, -1, 0) - np.roll(high, 1, 0)) / (2 * cell)
    n = np.dstack([-gx + tilt[..., 0] * edge, gy + tilt[..., 1] * edge, np.ones((N, N))])
    n = cv2.resize(n, (N // 2, N // 2), interpolation=cv2.INTER_AREA)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    rough = cv2.resize(np.clip(0.86 - 0.05 * fleck * 0.5 + 0.08 * (1 - edge), 0, 1), (N // 2, N // 2), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.clip(np.dstack([n[..., 0] * 127.5 + 127.5, n[..., 1] * 127.5 + 127.5, rough * 255]), 0, 255).astype(np.uint8)).save(f'{OUT}/ashlar_n.webp', quality=86, method=6)


if __name__ == '__main__':
    main()
