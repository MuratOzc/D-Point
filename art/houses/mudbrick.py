"""Clay bricks laid in clay mortar, from the bond of the red brick: python art/houses/mudbrick.py"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).resolve().parents[2] / 'public' / 'assets' / 'houses'
CLAY, MORTAR = np.array([0.375, 0.243, 0.138]), np.array([0.41, 0.273, 0.16])


def lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


src = Image.open(OUT / 'brick.webp').convert('RGB')
a = lin(np.asarray(src, np.float32) / 255)
soft = lambda x, s: gaussian_filter(x, s, mode='wrap')
light, red = a.mean(-1), a[..., 0] / np.maximum(a[..., 2], 1e-3)
brick = soft(np.clip((red - 2.1) / 1.2, 0, 1), 1.5)[..., None]
fine = np.clip(light / np.maximum(soft(light, 40), 1e-3), 0.35, 1.5)[..., None] ** 0.7
tone = 1 + 0.35 * (soft(light, 9) / light.mean() - 1)[..., None]
Image.fromarray((srgb((CLAY * brick + MORTAR * (1 - brick)) * fine * tone) * 255 + 0.5).astype(np.uint8)).save(OUT / 'mudbrick.webp', quality=82)
(OUT / 'mudbrick_n.webp').write_bytes((OUT / 'brick_n.webp').read_bytes())
