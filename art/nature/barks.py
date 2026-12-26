"""Bark and raw wood sheets -> public/assets/foliage/<name>.webp and <name>_n.webp (normal x, y; blue = roughness).
python -I art/nature/barks.py <folder with the palm_tree_bark maps diff, nor_gl, rough>"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

LIB = Path(__file__).resolve().parents[1] / '_work/library'
OUT = Path(__file__).resolve().parents[2] / 'public/assets/foliage'
N = 1024
rng = np.random.default_rng(5)


def load(path, grey=False):
    im = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE if grey else cv2.IMREAD_COLOR)
    assert im is not None, path
    k = min(1, N / min(im.shape[:2]))
    im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    return im.astype(np.float32) / 255 if grey else im[..., ::-1].astype(np.float32) / 255


def even(c, keep=0.35):
    """Takes out large light and dark areas, so a repeat does not show."""
    big = cv2.GaussianBlur(np.tile(cv2.resize(c, (64, 64), interpolation=cv2.INTER_AREA), (3, 3, 1)), (0, 0), 7)[60:132, 60:132]
    k = c.shape[1] / 64, c.shape[0] / 64
    big = cv2.resize(big, None, fx=k[0], fy=k[1], interpolation=cv2.INTER_LINEAR)[int(4 * k[1]):, int(4 * k[0]):][:c.shape[0], :c.shape[1]]
    return np.clip(c / big * (c.mean((0, 1)) * (1 - keep) + big * keep), 0, 1)


def grade(c, grey, tint, gain, contrast=1.0):
    lin = c ** 2.2
    l = lin.mean(2, keepdims=True)
    lin = (lin * (1 - grey) + l * grey) * tint
    m = lin.mean((0, 1))
    lin = m * gain / m.mean() * np.maximum(lin / m, 1e-3) ** contrast
    return np.clip(lin, 0, 1) ** (1 / 2.2)


def save(name, c, nor, rough):
    size = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)
    c, nor, rough = size(c), size(nor), size(rough)
    u8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
    Image.fromarray(u8(c)).save(OUT / f'{name}.webp', quality=82, method=6)
    Image.fromarray(np.dstack([u8(nor[..., 0]), u8(nor[..., 1]), u8(rough)])).save(OUT / f'{name}_n.webp', quality=84, method=6)
    print(name, 'mean', (c ** 2.2).mean((0, 1)).round(3), [(OUT / f'{name}{e}.webp').stat().st_size // 1024 for e in ('', '_n')], 'KB')


def acg(name):
    d = LIB / 'library/acg' / name
    n = load(d / f'{name}_4K-JPG_NormalDX.jpg')
    n[..., 1] = 1 - n[..., 1]
    return load(d / f'{name}_4K-JPG_Color.jpg'), n, load(d / f'{name}_4K-JPG_Roughness.jpg', True)


def rings():
    """End grain, twice as high as wide, centre in the middle."""
    y, x = np.mgrid[0:N, 0:N // 2].astype(np.float32)
    x, y = (x / (N // 2) - 0.5) * 2, (y / N - 0.5) * 2
    a, r = np.arctan2(y, x), np.hypot(x, y)
    r = r * (1 + 0.03 * np.sin(3 * a + 1) + 0.015 * np.sin(7 * a))
    ring = 0.5 + 0.5 * np.sin(r * 95 + 3 * np.sin(r * 11))
    crack = np.zeros_like(r)
    for k in range(7):
        d = np.abs((a - (k * 0.9 + rng.uniform(-0.2, 0.2)) + np.pi) % (2 * np.pi) - np.pi) * r
        crack = np.maximum(crack, np.exp(-(d / 0.012) ** 2) * np.clip(r * 1.6 - rng.uniform(0, 0.5), 0, 1))
    wood = np.array([0.50, 0.36, 0.20]) * (0.72 + 0.28 * ring[..., None]) * np.where(r < 0.45, 0.82, 1)[..., None]
    wood = wood * (1 - 0.65 * crack[..., None]) * rng.normal(1, 0.05, r.shape)[..., None]
    edge = np.clip((r - 0.93) / 0.04, 0, 1)[..., None]
    h = ring * 0.25 - crack
    gx, gy = cv2.Sobel(h.astype(np.float32), cv2.CV_32F, 1, 0) * 0.16, cv2.Sobel(h.astype(np.float32), cv2.CV_32F, 0, 1) * 0.16
    return np.clip(wood * (1 - edge) + np.array([0.09, 0.065, 0.045]) * edge, 0, 1) ** (1 / 2.2), np.dstack([0.5 - gx, 0.5 + gy, np.ones_like(gx)])


def agave():
    """One leaf, gutter in the middle, tip at the top."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    y, side = 1 - y, np.abs(x - 0.5) * 2
    streak = cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), sigmaX=3, sigmaY=60)
    streak /= streak.std()
    c = np.array([0.19, 0.27, 0.19]) * (1 + 0.10 * streak + 0.18 * (side - 0.4))[..., None]
    c = c * (1 - np.clip(1 - y * 5, 0, 1)[..., None]) + np.array([0.42, 0.44, 0.27]) * np.clip(1 - y * 5, 0, 1)[..., None]
    rim = np.clip((side - 0.93) / 0.03, 0, 1)[..., None]
    thorn = (np.abs((y * 26) % 1 - 0.5) < 0.12)[..., None] * rim
    c = c * (1 - rim) + np.array([0.40, 0.38, 0.20]) * rim
    c = c * (1 - thorn) + np.array([0.07, 0.03, 0.015]) * thorn
    tip = np.clip((y - 0.94) / 0.03, 0, 1)[..., None]
    c = c * (1 - tip) + np.array([0.06, 0.03, 0.02]) * tip
    return np.clip(c, 0, 1).astype(np.float32) ** (1 / 2.2), np.dstack([0.5 + 0.02 * streak, np.full((N, N), 0.5, np.float32), np.full((N, N), 0.55, np.float32)])


if __name__ == '__main__':
    palm = Path(sys.argv[1])
    c, n, r = acg('Bark001')
    save('bark_willow', grade(even(np.tile(c, (1, 2, 1))), 0.5, (1.0, 0.90, 0.77), 0.10, 1.15), np.tile(n, (1, 2, 1)), np.tile(r, (1, 2)))
    c, n, r = acg('Bark007')
    save('bark_linden', grade(even(c), 0.6, (1.0, 0.90, 0.76), 0.095, 1.15), n, r)
    c, n, r = acg('Bark012')
    save('bark_olive', grade(even(c), 0.65, (1.0, 0.88, 0.74), 0.098, 1.3), n, r)
    raw = LIB / 'out/env/_textures/RawWood'
    c, n = load(raw / 'RawWood_BaseColor.jpg'), load(raw / 'RawWood_Normal.png')
    print('raw wood', c.shape, n.shape)
    r = np.full(c.shape[:2], 0.85, np.float32)
    save('bark_dead', grade(even(c), 0.85, (1.0, 0.95, 0.88), 0.17, 1.35), n, r)
    pine = LIB / 'library/ph/textures/pine_bark'
    n = load(pine / 'nor_dx.jpg')
    n[..., 1] = 1 - n[..., 1]
    save('bark_pine', grade(even(load(pine / 'Diffuse.jpg')), 0.45, (1.0, 0.86, 0.72), 0.115, 1.1), n, load(pine / 'arm.jpg')[..., 1])
    save('bark_palm', grade(even(load(palm / 'diff.jpg')), 0.3, (1.0, 0.95, 0.86), 0.17, 1.15), load(palm / 'nor_gl.jpg'), load(palm / 'rough.jpg', True))
    ec, en = rings()
    side = cv2.resize(grade(c, 0.1, (1.0, 0.86, 0.62), 0.34, 1.2), (N // 2, N), interpolation=cv2.INTER_AREA)
    save('wood', np.concatenate([side, ec.astype(np.float32)], 1), np.concatenate([cv2.resize(n, (N // 2, N), interpolation=cv2.INTER_AREA), en.astype(np.float32)], 1), np.full((N, N), 0.85, np.float32))
    ac, an = agave()
    save('agave', ac, an, an[..., 2])
