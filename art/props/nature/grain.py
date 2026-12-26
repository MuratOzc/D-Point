"""Noise for sheets and shapes, numpy only."""
import numpy as np


def _hash(i, seed):
    n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 + seed * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


def noise(p, size=1.0, seed=0):
    """Value noise in -1..1 at points (n, 3)."""
    q = np.asarray(p, np.float64) / size
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        out = out + _hash(i + o, seed) * np.prod(np.where(o, f, 1 - f), axis=-1)
    return out * 2 - 1


def fbm(p, size=1.0, seed=0, octaves=4, gain=0.5):
    return sum(noise(p, size / 2 ** o, seed + o * 17) * gain ** o for o in range(octaves))


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

