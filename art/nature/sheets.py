"""EXR passes from sprays.py -> public/assets/foliage/<name>.webp (colour) and <name>_n.webp (normal x, y; blue = cut-out).
python art/nature/sheets.py <scratch dir> [sheet ...]"""
import os
import struct
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / 'public/assets/foliage'
ROCK = Path(__file__).resolve().parents[1] / '_work/library/library/ph/textures/lichen_rock'


def exr(path):
    """Scan-line EXR with ZIP compression and float channels, as RGBA."""
    b, at, head = path.read_bytes(), 8, {}
    while b[at]:
        key, kind = b[at:b.index(0, at)], b.index(0, at) + 1
        end = b.index(0, kind) + 1
        size = struct.unpack_from('<i', b, end)[0]
        head[key.decode()] = b[end + 4:end + 4 + size]
        at = end + 4 + size
    names, c = [], head['channels']
    while c[0]:
        k = c.index(0)
        assert struct.unpack_from('<i', c, k + 1)[0] == 2
        names.append(c[:k].decode())
        c = c[k + 17:]
    x0, y0, x1, y1 = struct.unpack('<4i', head['dataWindow'])
    assert head['compression'][0] == 3
    w, h, n = x1 - x0 + 1, y1 - y0 + 1, len(names)
    out = np.empty((h, n, w), '<f4')
    for off in struct.unpack_from(f'<{(h + 15) // 16}Q', b, at + 1):
        y, size = struct.unpack_from('<2i', b, off)
        rows = min(16, h - (y - y0))
        raw = b[off + 8:off + 8 + size]
        if size < rows * n * w * 4:
            d = np.frombuffer(zlib.decompress(raw), np.uint8).astype(np.int64)
            d[1:] -= 128
            d, m = (np.cumsum(d) & 255).astype(np.uint8), (len(d) + 1) // 2
            raw = np.empty(len(d), np.uint8)
            raw[0::2], raw[1::2] = d[:m], d[m:]
            raw = raw.tobytes()
        out[y - y0:y - y0 + rows] = np.frombuffer(raw, '<f4').reshape(rows, n, w)
    return np.stack([out[:, names.index(k)] for k in 'RGBA'], 2).astype(np.float64)


def half(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def fill(rgb, a):
    """Spreads the colour of covered pixels outwards, so smaller mip levels do not go dark at the edges."""
    i = ndimage.distance_transform_edt(a < 0.35, return_distances=False, return_indices=True)
    near, wide = rgb[i[0], i[1]], ndimage.gaussian_filter(rgb * a[..., None], (14, 14, 0)) / np.maximum(ndimage.gaussian_filter(a, 14), 1e-3)[..., None]
    d = np.clip(ndimage.distance_transform_edt(a < 0.35) / 12, 0, 1)[..., None]
    mean = (rgb * a[..., None]).sum((0, 1)) / a.sum()
    wide = np.where(ndimage.gaussian_filter(a, 14)[..., None] > 0.004, wide, mean)
    return near * (1 - d) + wide * d


def sheet(src, name):
    c, n, o = (half(exr(src / f'{name}_{p}.exr')) for p in ('color', 'normal', 'ao'))
    a = np.clip(c[..., 3], 0, 1)
    k = np.maximum(a, 1e-3)[..., None]
    col, nor, ao = c[..., :3] / k, n[..., :3] / k * 2 - 1, np.clip(o[..., 0] / k[..., 0], 0, 1)
    nor = np.stack([-nor[..., 0], nor[..., 2], np.maximum(nor[..., 1], 0.15)], 2)
    nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    lit = np.clip(nor @ [0.25, 0.76, 0.6], 0, 1)
    relief = (0.22 + 0.78 * ao ** 1.4) * (0.62 + 0.62 * lit)
    col *= (relief / ((relief * a).sum() / a.sum()) * 0.86)[..., None]
    col = fill(col, a)
    nor = fill(nor, a)
    nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    if name == 'herbs':
        n4 = len(col) // 4
        pic = lambda f: cv2.resize(cv2.imread(str(ROCK / f)), (n4, n4), interpolation=cv2.INTER_AREA)[..., ::-1] / 255
        lin = pic('Diffuse.jpg') ** 2.2
        lin = lin.mean(2, keepdims=True) * 0.8 * [1.04, 1.0, 0.93] + lin * 0.2
        col[:n4, -n4:], a[:n4, -n4:] = lin * (0.17 / lin.mean()), 1
        d = pic('nor_dx.jpg') * 2 - 1
        nor[:n4, -n4:] = d * [1, -1, 1]
    if a.mean() < 0.1:
        a = np.maximum(a, 0.33 * np.clip(ndimage.gaussian_filter(ndimage.maximum_filter(a, 5), 1) * 1.2, 0, 1))
    u8 = lambda v: np.clip(np.round(v * 255), 0, 255).astype(np.uint8)
    Image.fromarray(u8(srgb(col))).save(OUT / f'{name}.webp', quality=84, method=6)
    Image.fromarray(np.dstack([u8(nor[..., :2] * 0.5 + 0.5), u8(a)])).save(OUT / f'{name}_n.webp', quality=86, method=6)
    lin = (col * a[..., None]).sum((0, 1)) / a.sum()
    print(name, 'cover %.2f' % a.mean(), 'mean', lin.round(3), [os.path.getsize(OUT / f'{name}{e}.webp') // 1024 for e in ('', '_n')], 'KB')
    return cv2.resize(srgb(col * a[..., None] + 0.35 * (1 - a[..., None])), (400, 400), interpolation=cv2.INTER_AREA)


if __name__ == '__main__':
    src = Path(sys.argv[1])
    names = sys.argv[2:] or sorted(p.name[:-10] for p in src.glob('*_color.exr'))
    with ProcessPoolExecutor(4) as pool:
        pics = list(pool.map(sheet, [src] * len(names), names))
    w = min(5, len(pics))
    pics += [np.zeros_like(pics[0])] * (-len(pics) % w)
    Image.fromarray(np.uint8(np.concatenate([np.concatenate(pics[i:i + w], 1) for i in range(0, len(pics), w)]) * 255)).save(src / 'sheets.png')
