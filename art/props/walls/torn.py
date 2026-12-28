"""Outlines of broken masonry: drawn as a picture of whole blocks, then traced and cut into triangles. x runs right, y up, metres."""
import math

import cv2
import numpy as np
from scipy import ndimage

C = 2.6 / 34
STEP = C / 2
BLOCK = (0.40, 3 * C)


class Sheet:
    """What stands, as a picture over x0..x1, y0..y1."""

    def __init__(self, x0, x1, y0, y1):
        self.x0, self.y0 = x0, y0
        nx, ny = round((x1 - x0) / STEP), round((y1 - y0) / STEP)
        self.dx, self.dy = (x1 - x0) / nx, (y1 - y0) / ny
        self.x, self.y = np.meshgrid(x0 + (np.arange(nx) + 0.5) * self.dx, y0 + (np.arange(ny) + 0.5) * self.dy)

    def blocks(self, want, seed):
        """Every block of the wall stays or goes as a whole."""
        g = np.random.default_rng(seed)
        row = np.floor(self.y / BLOCK[1]).astype(int)
        row -= row.min()
        shift = g.uniform(0, 1, row.max() + 1)
        col = np.floor(self.x / BLOCK[0] + shift[row]).astype(int)
        col -= col.min()
        key = row * (col.max() + 1) + col
        n = np.bincount(key.ravel())
        part = np.bincount(key.ravel(), want.ravel().astype(float)) / np.maximum(n, 1)
        return (part > g.uniform(0.35, 0.65, len(n)))[key]

    def whole(self, mask):
        """The largest piece alone, thin bridges and pinholes taken out."""
        m = cv2.morphologyEx(np.pad(mask, 3, mode='edge').astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))[3:-3, 3:-3]
        l, n = ndimage.label(m)
        return l == 1 + int(np.argmax(np.bincount(l.ravel())[1:])) if n else m > 0

    def loops(self, mask, eps, least=0.03):
        """[(outer loop, counterclockwise, [holes, clockwise])] of a picture."""
        k = 4
        big = np.kron(np.pad(mask, 1).astype(np.uint8), np.ones((k, k), np.uint8))
        found, tree = cv2.findContours(big, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        out = {}
        for i, c in enumerate(found):
            c = cv2.approxPolyDP(c, eps / self.dx * k, True)[:, 0].astype(float)
            p = np.stack([self.x0 + ((c[:, 0] + 0.5) / k - 1) * self.dx, self.y0 + ((c[:, 1] + 0.5) / k - 1) * self.dy], 1)
            a = area(p) if len(p) > 2 else 0
            if abs(a) < least:
                continue
            up = tree[0][i][3]
            p = p[::-1] if (a > 0) != (up < 0) else p
            out.setdefault(i if up < 0 else up, [None, []])
            if up < 0:
                out[i][0] = p
            else:
                out[up][1].append(p)
        return [(o, h) for o, h in out.values() if o is not None]

    def at(self, mask, x, y):
        i, j = int((y - self.y0) / self.dy), int((x - self.x0) / self.dx)
        return 0 <= i < mask.shape[0] and 0 <= j < mask.shape[1] and bool(mask[i, j])

    def runs(self, mask, y, least=0.3):
        """Where the wall stands at height y: [(from, to)]."""
        r = np.diff(np.pad(mask[min(int((y - self.y0) / self.dy), mask.shape[0] - 1)].astype(int), 1))
        return [(self.x0 + a * self.dx, self.x0 + b * self.dx) for a, b in zip(np.flatnonzero(r > 0), np.flatnonzero(r < 0)) if (b - a) * self.dx > least]

    def tops(self, mask):
        """Highest point over every column."""
        n = mask.shape[0]
        return self.x[0], self.y0 + np.where(mask.any(0), n - np.argmax(mask[::-1], 0), 0) * self.dy


def area(p):
    x, y = p[:, 0], p[:, 1]
    return float(x @ np.roll(y, -1) - y @ np.roll(x, -1)) / 2


def turn(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def triangles(loops):
    out = []
    for outer, holes in loops:
        p = [tuple(q) for q in outer]
        for h in sorted(holes, key=lambda h: -h[:, 0].max()):
            p = bridge(p, [tuple(q) for q in h])
        out += ears(p)
    return out


def bridge(p, h):
    """The loop p with the hole h joined to it by the shortest cut that crosses nothing."""
    edges = list(zip(p, p[1:] + p[:1])) + list(zip(h, h[1:] + h[:1]))
    crosses = lambda a, b: any(len({a, b, c, d}) == 4 and turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0 for c, d in edges)
    for _, i, j in sorted((math.dist(a, b), i, j) for i, a in enumerate(p) for j, b in enumerate(h)):
        a, b, before, after = p[i], h[j], p[i - 1], p[(i + 1) % len(p)]
        inside = (turn(before, a, b) > 0 and turn(a, after, b) > 0) if turn(before, a, after) >= 0 else (turn(before, a, b) > 0 or turn(a, after, b) > 0)
        if inside and not crosses(a, b):
            return p[:i + 1] + h[j:] + h[:j + 1] + p[i:]
    return p


def ears(p):
    """Cuts the ear with the widest smallest angle first, which keeps splinters away."""
    p, out = list(p), []

    def worth(i):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        t = turn(a, b, c)
        if abs(t) <= 1e-9:
            return 0
        if t < 0:
            return -1
        if any(q not in (a, b, c) and turn(a, b, q) >= 0 and turn(b, c, q) >= 0 and turn(c, a, q) >= 0 for q in p):
            return -1
        return t / max(math.dist(a, b), math.dist(b, c), math.dist(c, a)) ** 2
    w = [worth(i) for i in range(len(p))]
    while len(p) > 3:
        i = int(np.argmax(w))
        if w[i] < 0:
            break
        if w[i] > 0:
            out.append((p[i - 1], p[i], p[(i + 1) % len(p)]))
        p.pop(i)
        w.pop(i)
        w = [worth(j) if v < 0 or j in ((i - 1) % len(p), i % len(p)) else v for j, v in enumerate(w)]
    return out + ([tuple(p)] if len(p) == 3 else [])


def band(tris, lo, hi):
    """The part of the triangles between two heights."""
    out = []
    for t in tris:
        q = list(t)
        for y, s in ((lo, 1), (hi, -1)):
            r = []
            for a, b in zip(q, q[1:] + q[:1]):
                u, v = (a[1] - y) * s, (b[1] - y) * s
                if u >= 0:
                    r.append(a)
                if u * v < 0:
                    r.append((a[0] + (b[0] - a[0]) * u / (u - v), y))
            q = r
        out += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return out


def wave(x, seed, size):
    """Smooth noise from -1 to 1 along x, one swing about every `size` metres."""
    g = np.random.default_rng(seed)
    k = np.arange(-40, 41) * size
    return np.interp(x, k, g.uniform(-1, 1, len(k)))


def patches(sheet, seed, size):
    """Smooth noise over the wall, about -1 to 1."""
    n = ndimage.gaussian_filter(np.random.default_rng(seed).normal(size=sheet.x.shape), size / sheet.dx, mode='nearest')
    return n / (2 * n.std())
