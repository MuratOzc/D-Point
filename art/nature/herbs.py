"""Small plants for the ground, 16 pictures in one sheet: public/assets/foliage/herbs.webp and herbs_n.webp.
blender -b -P art/nature/herbs.py -- <scratch dir>    then: python art/nature/sheets.py <scratch dir> herbs
Columns from the left, rows from the bottom: 0 fern frond, 1 dock leaf, 2 nettle, 3 maize leaf | 4 maize tassel, 5 sunflower head, 6 sunflower leaf, 7 beet leaf
| 8 lavender, 9 reed, 10 umbels, 11 poppies | 12 ox-eye daisies, 13 thistle and dry stalks, 14 leaf litter from above, 15 rock.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import sprays
from sprays import Buf, along, ball, drawn_leaf, leaf, path, scanned, stick
from treegen import norm

GRASS, LIME, STRAW = (0.085, 0.135, 0.035), (0.13, 0.20, 0.045), (0.36, 0.28, 0.13)
FLAT = np.array([0, 1.0, 0])


def blade(b, rng, P, w, col, fold=0.25):
    """Long leaf along a path, seen flat, with a lighter midrib."""
    t = np.linspace(0, 1, len(P))
    d = norm(np.gradient(P, axis=0))
    x = norm(np.cross(d, FLAT + rng.normal(0, 0.2, 3)))
    ww = (w * np.sin(np.pi * np.clip(0.1 + 0.9 * t, 0, 1) ** 0.75) ** 0.7)[:, None]
    n = np.cross(x, d)
    V = np.concatenate([P, P + x * ww + n * ww * fold, P - x * ww + n * ww * fold])
    k, T = len(P), []
    for i in range(k - 1):
        T += [(i, k + i, k + i + 1), (i, k + i + 1, i + 1), (i, i + 1, 2 * k + i + 1), (i, 2 * k + i + 1, 2 * k + i)]
    c = np.asarray(col) * np.concatenate([np.full(k, 1.5), np.full(2 * k, 0.95)])[:, None] * rng.uniform(0.85, 1.15)
    b.add(V, T, c)


def broadleaf(b, rng, w, h, col, vein, waves, tip=0.8, stalk=0.2, stalk_col=None, lengthwise=False):
    """One big leaf filling the cell: outline with waves, side veins as ridges."""
    n, m = 60, 14
    t = np.linspace(0, 1, n)
    out = np.sin(np.pi * t ** tip) ** 0.62 * (1 + waves * 0.035 * (np.sin(t * 31 + rng.uniform(0, 6)) + 0.7 * np.sin(t * 53)))
    s = np.linspace(-1, 1, m * 2 + 1)
    X = s[None] * out[:, None] * w / 2
    Z = stalk * h + (t[:, None] - 0.10 * np.abs(s[None]) ** 1.5) * h * (0.97 - stalk)
    ridge = np.abs((((s[None] * 5 + 0 * t[:, None]) if lengthwise else (t[:, None] - 0.35 * np.abs(s[None])) * 9)) % 1 - 0.5) * 2
    Y = 0.02 * w * ridge + 0.03 * w * waves * np.sin(t * 31)[:, None] * np.abs(s[None]) ** 2
    c = np.asarray(col) * (0.82 + 0.24 * ridge[..., None]) * (1 + 0.12 * rng.normal(size=(n, m * 2 + 1, 1)))
    rib = np.exp(-((s[None] * out[:, None]) / 0.05) ** 2)[..., None] + 0.28 * np.exp(-((1 - ridge) / 0.12) ** 2)[..., None]
    c = c * (1 - np.clip(rib, 0, 1)) + np.asarray(vein) * np.clip(rib, 0, 1)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m * 2), indexing='ij')
    q, W = (i * (m * 2 + 1) + j).ravel(), m * 2 + 1
    b.add(np.stack([X, Y, Z], 2), np.concatenate([np.stack([q, q + 1, q + W + 1], 1), np.stack([q, q + W + 1, q + W], 1)])[:, ::-1], c.reshape(-1, 3))
    stick(b, [(0, 0, 0), (0, -0.01, h * stalk * 0.6), (0, 0, h * (stalk + 0.25))], w * 0.035, w * 0.018, stalk_col or vein, 6)


def petals(b, rng, p, r, n, col, face, wide=0.5, rows=1):
    face = norm(np.asarray(face, float))
    x = norm(np.cross(face, [0.3, 0.1, 1.0]))
    y = np.cross(face, x)
    for q in range(rows):
        for k in range(n):
            a = 2 * np.pi * (k + 0.5 * q) / n + rng.normal(0, 0.06)
            d = np.cos(a) * x + np.sin(a) * y
            V, T, c, _ = drawn_leaf('oval', col)
            V = V * [wide / 0.27 * 0.5, 1]
            leaf(b, (V, T, c, None), p + d * r * 0.18, d + face * rng.uniform(0.0, 0.3), face, r * rng.uniform(0.75, 0.88) * (1 - 0.12 * q), rng, (1, 1, 1), 0.15, 0.3)


def fern(b, rng, w, h):
    main = path(rng, (0, 0, 0), (0.02, 0, 1), h * 0.93, 10, 0.02)
    stick(b, main, 0.006, 0.0015, (0.16, 0.15, 0.05))
    shape = drawn_leaf('oval', (1, 1, 1))
    for i in range(20):
        t = 0.08 + 0.91 * i / 20
        q, ax = along(main, t)
        l = w * 0.56 * min(1, 0.5 + 1.7 * t) * (1 - t) ** 0.7 + 0.014
        for s in (-1, 1):
            rib = path(rng, q, np.array([s, 0, 0]) + ax * 0.35, l, 5, 0.02, (0, 0, 0.05))
            stick(b, rib, 0.0016, 0.0006, (0.12, 0.15, 0.04), 3)
            n = max(4, int(l / 0.0125))
            for j in range(n):
                p, a2 = along(rib, 0.05 + 0.93 * j / n)
                for u in (-1, 1):
                    d = np.array([-a2[2], 0, a2[0]]) * u + a2 * 0.35
                    leaf(b, shape, p, d, FLAT + rng.normal(0, 0.12, 3), 0.0215 * h * (1 - 0.72 * j / n) * min(1, 0.35 + 2.2 * l / w), rng, (0.082, 0.140, 0.034), 0.1, 0.2)


def nettle(b, rng, w, h):
    teeth = drawn_leaf('birch', (1, 1, 1))
    V, T, c, _ = teeth
    V = V * [1.9, 1]
    for x0, H in ((0, 0.95), (-0.2, 0.74), (0.2, 0.66)):
        main = path(rng, (x0 * w * 0.35, rng.uniform(-0.04, 0.04), 0), (x0 * 0.35, 0, 1), h * H, 8, 0.03)
        stick(b, main, 0.005, 0.002, (0.13, 0.14, 0.05))
        n = 9
        for i in range(n):
            t = 0.16 + 0.82 * i / n
            q, ax = along(main, t)
            a = rng.uniform(-0.3, 0.3) + (np.pi / 2 if i % 2 else 0)
            for s in (-1, 1):
                d = np.array([s * np.cos(a), s * np.sin(a), 0.15 - 0.5 * (1 - t)])
                leaf(b, (V, T, c, None), q, d, np.array([0, 0.55, 0.8]) + rng.normal(0, 0.2, 3), w * 0.30 * (1.05 - 0.6 * t), rng, (0.055, 0.115, 0.030), 0.35, 0.9)
            for _ in range(3 if t > 0.35 else 0):
                stick(b, path(rng, q, rng.normal(0, 1, 3) * [1, 1, 0] - [0, 0, 0.7], 0.05, 3, 0.2), 0.0025, 0.001, (0.20, 0.22, 0.10), 3)


def maize_leaf(b, rng, w, h):
    broadleaf(b, rng, w * 0.92, h, (0.062, 0.128, 0.028), (0.17, 0.23, 0.10), 0.15, 0.55, 0.0, lengthwise=True)


def tassel(b, rng, w, h):
    main = path(rng, (0, 0, 0), (0, 0, 1), h * 0.94, 8, 0.02)
    stick(b, main, 0.007, 0.002, (0.20, 0.24, 0.08))
    for i in range(16):
        q, ax = along(main, 0.35 + 0.4 * i / 16)
        s = path(rng, q, np.array([(-1) ** i * rng.uniform(0.3, 0.9), rng.uniform(-0.4, 0.4), 0]) + ax, h * rng.uniform(0.3, 0.5), 6, 0.06, (0, 0, -0.05))
        stick(b, s, 0.003, 0.001, (0.30, 0.24, 0.10), 4)
        for t in np.linspace(0.1, 1, 26):
            p, a2 = along(s, t)
            leaf(b, drawn_leaf('oval', (1, 1, 1)), p, a2 + rng.normal(0, 0.5, 3), FLAT, 0.014, rng, (0.36, 0.27, 0.11))


def sunflower(b, rng, w, h):
    c, R = np.array([0, 0, h / 2]), w * 0.47
    petals(b, rng, c, R, 26, (0.78, 0.42, 0.012), (0, 1, 0), 0.30, 2)
    n = 700
    k = np.arange(n) + 0.5
    r, a = R * 0.52 * np.sqrt(k / n), k * 2.39996
    for i in range(n):
        p = c + np.array([np.cos(a[i]) * r[i], 0.04 * R + 0.10 * R * (1 - (r[i] / (R * 0.52)) ** 2), np.sin(a[i]) * r[i]])
        u = r[i] / (R * 0.52)
        col = np.array([0.050, 0.028, 0.012]) if u < 0.55 else np.array([0.16, 0.085, 0.02]) if u < 0.85 else np.array([0.42, 0.22, 0.02])
        leaf(b, drawn_leaf('oval', col), p, np.array([np.cos(a[i]), 0.9, np.sin(a[i])]), np.array([-np.cos(a[i]), 0.6, -np.sin(a[i])]), R * 0.055, rng, (1, 1, 1))
    ball(b, c - np.array([0, R * 0.24, 0]), R * 0.27, ((0.045, 0.026, 0.012), (0.06, 0.035, 0.015)), rng)


def lavender(b, rng, w, h):
    for i in range(34):
        x = rng.uniform(-1, 1)
        main = path(rng, (x * w * 0.10, rng.uniform(-0.08, 0.08), 0), (x * 0.55, rng.uniform(-0.2, 0.2), 1), h * rng.uniform(0.62, 0.95) * (1 - 0.18 * x * x), 6, 0.03)
        stick(b, main, 0.0022, 0.001, (0.17, 0.21, 0.12), 3)
        for t in np.linspace(0.05, 0.45, 9):
            q, ax = along(main, t)
            leaf(b, drawn_leaf('lance', (1, 1, 1)), q, ax + rng.normal(0, 0.6, 3), FLAT, 0.05, rng, (0.20, 0.25, 0.15))
        for t in np.linspace(0.68, 1, 22):
            q, ax = along(main, t)
            leaf(b, drawn_leaf('oval', (1, 1, 1)), q, ax * 0.5 + rng.normal(0, 0.8, 3), FLAT, 0.016, rng, (0.17, 0.10, 0.36))


def reed(b, rng, w, h):
    for i in range(9):
        x = (i - 4) / 4 + rng.uniform(-0.1, 0.1)
        main = path(rng, (x * w * 0.17, rng.uniform(-0.1, 0.1), 0), (x * 0.09, 0, 1), h * rng.uniform(0.62, 0.95), 10, 0.012)
        plume = i % 3 == 0
        stick(b, main, 0.005, 0.0022, (0.20, 0.21, 0.08), 4)
        for k in range(7):
            q, ax = along(main, 0.08 + 0.72 * k / 7)
            s = (-1) ** k
            blade(b, rng, path(rng, q, np.array([s * rng.uniform(0.12, 0.35), rng.uniform(-0.1, 0.1), 1]), h * rng.uniform(0.22, 0.38), 8, 0.02, (s * 0.035, 0, -0.05)), 0.012, (0.12, 0.17, 0.045))
        if plume:
            for k in range(46):
                q, ax = along(main, rng.uniform(0.82, 1))
                stick(b, path(rng, q, ax + np.array([rng.uniform(0.1, 0.8), rng.uniform(-0.4, 0.4), 0]), rng.uniform(0.05, 0.13), 4, 0.1, (0.05, 0, -0.1)), 0.0035, 0.001, (0.20, 0.13, 0.09), 3)


def umbels(b, rng, w, h):
    for x0, H in ((-0.12, 0.95), (0.16, 0.8), (0.02, 0.66)):
        main = path(rng, (x0 * w * 0.5, rng.uniform(-0.05, 0.05), 0), (x0 * 0.7, 0, 1), h * H * 0.86, 7, 0.04)
        stick(b, main, 0.0045, 0.002, (0.13, 0.17, 0.06))
        for t in (0.15, 0.3, 0.45):
            q, ax = along(main, t)
            rib = path(rng, q, np.array([rng.choice([-1, 1]), 0.1, 0.5]), 0.16, 5, 0.05)
            stick(b, rib, 0.0015, 0.0008, GRASS, 3)
            for u in np.linspace(0.2, 1, 12):
                p, a2 = along(rib, u)
                for s in (-1, 1):
                    leaf(b, drawn_leaf('birch', (1, 1, 1)), p, np.array([-a2[2], 0, a2[0]]) * s + a2 * 0.6, FLAT, 0.045 * (1.1 - 0.7 * u), rng, (0.095, 0.16, 0.045))
        heads = [main]
        for t in (0.6, 0.75):
            q, ax = along(main, t)
            s = path(rng, q, ax + np.array([rng.choice([-1, 1]) * 0.6, 0, 0]), h * 0.24, 5, 0.04, (0, 0, 0.12))
            stick(b, s, 0.0028, 0.0015, (0.13, 0.17, 0.06))
            heads.append(s)
        for s in heads:
            tip, ax = s[-1], norm(s[-1] - s[-2])
            for k in range(13):
                a, r = k * 2.39996, 0.075 * np.sqrt((k + 0.5) / 13)
                e = tip + ax * (0.062 - 7.0 * r * r) + np.array([np.cos(a) * r, np.sin(a) * r, 0])
                stick(b, [tip, (tip + e) / 2 + ax * 0.004, e], 0.0009, 0.0007, (0.15, 0.20, 0.07), 3)
                for j in range(16):
                    g = e + np.array([rng.normal(0, 0.008), rng.normal(0, 0.008), rng.uniform(-0.002, 0.012)])
                    leaf(b, drawn_leaf('oval', (1, 1, 1)), g, rng.normal(0, 1, 3) * [1, 1, 0.3], np.array([0, 0.9, 0.5]), 0.010, rng, (0.56, 0.57, 0.48))


def meadow(b, rng, w, h, heads):
    for i in range(16):
        x = rng.uniform(-1, 1)
        blade(b, rng, path(rng, (x * w * 0.12, rng.uniform(-0.03, 0.03), 0), (x * 0.6, 0, 1), h * rng.uniform(0.3, 0.62), 7, 0.03, (x * 0.05, 0, -0.04)), 0.004, GRASS)
    for x0, H, kind in heads:
        main = path(rng, (x0 * w * 0.2, rng.uniform(-0.04, 0.04), 0), (x0 * 0.42, 0, 1), h * H, 7, 0.05)
        stick(b, main, 0.0022, 0.0014, (0.11, 0.15, 0.05), 4)
        for t in (0.12, 0.25, 0.4):
            q, ax = along(main, t)
            leaf(b, drawn_leaf('birch', (1, 1, 1)), q, ax + np.array([rng.choice([-1, 1]), 0, 0]), FLAT, 0.07 * (1.2 - t), rng, (0.10, 0.16, 0.05))
        p, face = main[-1], np.array([rng.uniform(-0.4, 0.4), 1.0, rng.uniform(0.1, 0.9)])
        if kind == 'poppy':
            petals(b, rng, p, 0.052, 4, (0.62, 0.030, 0.012), face, 0.95, 2)
            ball(b, p + norm(face) * 0.008, 0.009, ((0.02, 0.02, 0.02), (0.05, 0.06, 0.03)), rng)
        elif kind == 'corn':
            petals(b, rng, p, 0.036, 9, (0.075, 0.12, 0.62), face, 0.42, 2)
        elif kind == 'daisy':
            petals(b, rng, p, 0.040, 19, (0.80, 0.80, 0.76), face, 0.26)
            ball(b, p + norm(face) * 0.002, 0.012, ((0.70, 0.40, 0.02), (0.60, 0.30, 0.02)), rng)
        else:
            petals(b, rng, p, 0.026, 5, (0.78, 0.56, 0.015), face, 0.85, 1)


def thistle(b, rng, w, h):
    for x0, H in ((-0.3, 0.7), (0.0, 0.95), (0.32, 0.8)):
        main = path(rng, (x0 * w * 0.2, rng.uniform(-0.05, 0.05), 0), (x0 * 0.5, 0, 1), h * H, 8, 0.06)
        stick(b, main, 0.004, 0.0018, (0.27, 0.22, 0.12))
        lines = [main]
        for i in range(6):
            q, ax = along(main, 0.35 + 0.55 * i / 6)
            s = path(rng, q, np.array([(-1) ** i, rng.uniform(-0.5, 0.5), 0]) * 0.7 + ax, h * rng.uniform(0.12, 0.26), 5, 0.08, (0, 0, 0.1))
            stick(b, s, 0.002, 0.0012, (0.29, 0.23, 0.12), 3)
            lines.append(s)
        for i in range(8):
            q, ax = along(main, 0.05 + 0.7 * i / 8)
            leaf(b, drawn_leaf('birch', (1, 1, 1)), q, np.array([(-1) ** i, 0.2, rng.uniform(-0.6, 0.4)]), FLAT + rng.normal(0, 0.5, 3), 0.12 * (1.15 - i / 10), rng, (0.27, 0.22, 0.11), 0.6, 1.4)
        for s in lines:
            ball(b, s[-1], 0.015, ((0.24, 0.19, 0.09), (0.30, 0.22, 0.12)), rng)
            for k in range(26):
                d = rng.normal(0, 1, 3) * [1, 1, 0.5] + [0, 0, 0.9]
                stick(b, [s[-1], s[-1] + norm(d) * 0.018, s[-1] + norm(d) * rng.uniform(0.026, 0.036)], 0.0011, 0.0003, (0.40, 0.32, 0.20), 3)
    for i in range(14):
        x = rng.uniform(-1, 1)
        blade(b, rng, path(rng, (x * w * 0.15, rng.uniform(-0.03, 0.03), 0), (x * 0.8, 0, 1), h * rng.uniform(0.2, 0.5), 7, 0.04, (x * 0.06, 0, -0.06)), 0.004, STRAW)


def litter(b, rng, w, h):
    kinds = scanned('oak')
    for i in range(7):
        a = rng.uniform(0, 6.28)
        p = np.array([rng.uniform(-0.3, 0.3) * w, 0.004, h * rng.uniform(0.2, 0.8)])
        stick(b, path(rng, p - np.array([np.cos(a), 0, np.sin(a)]) * 0.1, (np.cos(a), 0, np.sin(a)), rng.uniform(0.15, 0.3), 6, 0.12), rng.uniform(0.002, 0.006), 0.0015, (0.13, 0.095, 0.065), 4)
    for i in range(230):
        r, a = 0.46 * np.sqrt(rng.random()), rng.uniform(0, 6.28)
        p = np.array([np.cos(a) * r * w, 0.002 + 0.0002 * i, h * 0.5 + np.sin(a) * r * h])
        t = rng.uniform(0, 6.28)
        tone = [(1.55, 0.70, 1.05), (1.15, 0.52, 0.95), (2.0, 0.95, 1.45), (0.85, 0.42, 0.85), (1.7, 0.66, 0.8)][rng.integers(5)]
        leaf(b, kinds[rng.integers(len(kinds))], p, np.array([np.cos(t), 0, np.sin(t)]), FLAT + rng.normal(0, 0.22, 3), rng.uniform(0.038, 0.068), rng, tone, 0.3, 0.6)


CELL = 0.5
MAKERS = [
    (0.42, 0.95, fern), (0.22, 0.60, lambda b, r, w, h: broadleaf(b, r, w * 0.92, h, (0.085, 0.150, 0.040), (0.17, 0.20, 0.09), 0.5, 0.85, 0.25)), (0.42, 0.85, nettle), (0.14, 1.0, maize_leaf),
    (0.36, 0.50, tassel), (0.36, 0.36, sunflower), (0.30, 0.36, lambda b, r, w, h: broadleaf(b, r, w * 0.92, h, (0.090, 0.150, 0.045), (0.19, 0.24, 0.10), 0.5, 0.55, 0.22)),
    (0.20, 0.42, lambda b, r, w, h: broadleaf(b, r, w * 0.92, h, (0.060, 0.130, 0.028), (0.19, 0.24, 0.11), 0.9, 0.9, 0.34)),
    (0.55, 0.62, lavender), (0.80, 2.1, reed), (0.70, 1.0, umbels),
    (0.42, 0.62, lambda b, r, w, h: meadow(b, r, w, h, [(-0.7, 0.72, 'poppy'), (0.0, 0.93, 'poppy'), (0.6, 0.78, 'corn'), (0.95, 0.6, 'poppy'), (-0.3, 0.55, 'corn')])),
    (0.42, 0.60, lambda b, r, w, h: meadow(b, r, w, h, [(-0.8, 0.70, 'daisy'), (-0.15, 0.90, 'daisy'), (0.45, 0.80, 'butter'), (0.9, 0.66, 'daisy'), (0.2, 0.6, 'butter'), (-0.5, 0.52, 'butter')])),
    (0.55, 0.90, thistle), (0.9, 0.9, litter), None,
]


def build(_name):
    """Every plant is squeezed to a square cell; undergrowth.ts stretches it back to `w` x `h`."""
    all_, S = Buf(), CELL
    for k, m in enumerate(MAKERS):
        x0, z0 = -((k % 4) + 0.5) * S, (k // 4) * S
        if m is None:
            continue
        w, h, make = m
        b = Buf()
        make(b, np.random.default_rng(900 + k), w, h)
        V = np.concatenate(b.v)
        V[:, 2] = np.where(V[:, 2] < 0, V[:, 2] * 0.1, V[:, 2])
        k1 = max(1.0, np.abs(V[:, 0]).max() / (w * 0.485))
        k2 = max(1.0, V[:, 2].max() / (h * 0.985))
        V = V / [k1 * w / S, 1, k2 * h / S] + [x0, 0, z0 + 0.004 * S]
        all_.add(V, np.concatenate(b.f), np.concatenate(b.c), np.concatenate(b.uv))
        all_.m[-1] = np.concatenate(b.m)
    return all_, dict(shapes='oak'), 4 * S, 4 * S


if __name__ == '__main__':
    out = Path(sys.argv[sys.argv.index('--') + 1])
    out.mkdir(parents=True, exist_ok=True)
    sprays.build = build
    sprays.PIXELS = 4096
    sprays.render('herbs', out)
