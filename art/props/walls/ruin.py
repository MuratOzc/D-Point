"""Kinds shard and stubwall: what still stands of burnt-out houses. Street side +z; behind it the rooms, storey by storey. python art/props/walls/ruin.py [--look]"""
import json
import math
import sys

import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt

import hf
import wl
from torn import Sheet, band, patches, triangles, wave
from wl import C, M, SPOT, Rx, Ry, Rz, Soup, blob, box, earth, fan, fit, lay, mound, quad, simple, stick, strew, strip, total

W, T, FLOOR, FOOT, HIGH = 3.2, 0.23, 3.25, -1.0, 7.8
PAINT = [(0.90, 0.76, 0.52), (0.84, 0.60, 0.46), (0.70, 0.73, 0.61), (0.86, 0.80, 0.67), (0.84, 0.63, 0.35), (0.66, 0.72, 0.71)]
PAPER = [(0.80, 0.86, 0.68), (0.98, 0.82, 0.62), (0.86, 0.66, 0.60), (0.70, 0.80, 0.84), (1.0, 0.92, 0.70), (0.90, 0.76, 0.78)]
TRIM = (0.92, 0.88, 0.80)
COAT, NEAR, MID = 0.012, 1050, 340
WINDOW, SHOP, DOOR = (0.575, 0.95, 2.70), (1.15, 0.50, 2.60), (0.62, FOOT, 2.55)


class Wall:
    """What still stands: the street leaf, the room leaf, and the openings that are still whole."""

    def __init__(self, seed, kind, low, blind):
        s, g = Sheet(-W, W, FOOT, 3.75 if low else 9.7), np.random.default_rng(seed + 9)
        self.s = s
        h = self.edge(seed, kind, low)
        x, y = s.x, s.y
        lean = np.clip((y - 0.6) / (1.8 if low else 6), 0, 1)
        side = lambda k: 0.1 + lean * (0.2 if low else 0.4) * (1 + wave(y, seed + k, 1.3))
        body = (y < 0.25) | ((x > -W + side(1)) & (x < W - side(2)))
        self.holes, gone = [], np.zeros_like(body)
        for col in (0, 1):
            for f in range(1 if low else 3):
                form = WINDOW if not low or kind not in (1, 2) else WINDOW if col else SHOP if kind == 2 else DOOR
                if blind or low and kind == 4:
                    continue
                m = -1.6 + 3.2 * col
                q = m - form[0], m + form[0], f * FLOOR + form[1] if form[1] > 0 else FOOT, f * FLOOR + form[2]
                over = (x > q[0]) & (x < q[1])
                whole = np.min(np.where(over, h, 99)) > q[3] + 0.4
                gone |= over & (y > q[2]) & ((y < q[3]) | (not whole))
                if whole:
                    self.holes.append(q)
                elif np.max(np.where(over, h, -9)) > q[2]:
                    near, far = [h[0, int((a + W) / s.dx)] for a in (q[0] - 0.3, q[1] + 0.3)]
                    gone_side = x > q[1] if far < near else x < q[0]
                    h = np.where(gone_side & (np.abs(x - m) < 1.7), np.minimum(h, q[2] + g.uniform(-0.5, 0.7) + 0.35 * wave(x, seed + col, 0.5)), h)
        body &= y < h
        leaf = lambda k: s.blocks(body & (y < h - 0.32 * np.abs(wave(x, seed + k, 0.8)) * (y > 0.4)), seed + k) & ~gone
        open_ = np.any([(x > a) & (x < b) & (y > c) & (y < d) for a, b, c, d in self.holes] or [np.zeros_like(body)], axis=0)
        firm = lambda m: ~open_ & cv2.morphologyEx(np.pad(m | open_, ((0, 0), (12, 12)), mode='edge').astype(np.uint8), cv2.MORPH_OPEN, np.ones((1, 13), np.uint8))[:, 12:-12].astype(bool)
        self.front = s.whole(firm(leaf(3)))
        self.back = s.whole(s.whole(firm(leaf(4))) & cv2.dilate(self.front.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool))
        self.both = self.front & self.back
        self.holes = [q for q in self.holes if all(s.at(self.both, a, b) for a in (q[0] - 0.1, q[1] + 0.1) for b in (q[3] + 0.1, (q[2] + q[3]) / 2))]
        self.loss = g.uniform(0.75, 1.15)

    def edge(self, seed, kind, low):
        """Height of the break over every place."""
        form = ([[3.3, 3.0, 1.7, 1.3, 0.7], [1.0, 1.5, 3.2, 3.4, 2.7], [3.4, 3.6, 3.5, 2.0, 1.1], [3.3, 3.5, 3.4, 1.8, 0.8], [2.2, 3.2, 2.3, 2.0, 1.0]] if low else
                [[8.3, 8.9, 6.6, 4.6, 3.4], [2.6, 4.4, 7.2, 9.2, 8.2], [6.6, 7.0, 5.0, 6.2, 5.1], [8.0, 9.3, 5.6, 3.1, 1.6]])[kind]
        x, k = self.s.x, 0.45 if low else 1
        return np.interp(x + 0.5 * wave(x, seed + 2, 1.5), np.linspace(-W, W, 5), form) + k * (0.55 * wave(x, seed, 1.1) + 0.3 * wave(x, seed + 1, 0.45))

    def bare(self, mask, seed, deep):
        """Where the coat has stayed on a leaf: off along the break and in patches."""
        d = distance_transform_edt(mask | self.inside()) * self.s.dx
        n = patches(self.s, seed, 0.28)
        keep = (d > deep * (1.1 + 0.9 * n)) & (n < 0.95 * self.loss) & mask
        return cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)

    def inside(self):
        """The whole openings, which count as wall for the coat."""
        x, y = self.s.x, self.s.y
        return np.any([(x > a - 0.05) & (x < b + 0.05) & (y > c - 0.05) & (y < d + 0.05) for a, b, c, d in self.holes] or [np.zeros_like(self.front)], axis=0)


def height(w, x):
    """Top of the ruin at x."""
    at, top = w.tops
    return float(np.interp(x, at, top))


def rims(loops, lo, hi, tone=0.85):
    """Broken faces and reveals of one leaf, from depth lo to hi."""
    out = []
    for outer, holes in loops:
        for l in (outer, *holes):
            for p, q in zip(l, np.roll(l, -1, 0)):
                if max(p[1], q[1]) > FOOT + 0.06:
                    up = abs(q[1] - p[1]) > abs(q[0] - p[0])
                    out.append(quad((*p, lo), (*q, lo), (*q, hi), (*p, hi), 'mason_brick', (p[0] + p[1], 0.2), (0, 0, 1) if up else (1, 0, 0), colour=tone * (1.12 if not up and q[0] < p[0] else 0.95)))
    return total(out)


def papers(tris, z, seed):
    """Room side: another paper on every storey."""
    g = np.random.default_rng(seed)
    kind, tint, shift = g.integers(0, 2, 4), [PAPER[i] for i in g.permutation(6)], g.uniform(0, 6.4)
    if kind[0] == kind[1]:
        kind[1] = 1 - kind[0]
    out = []
    for f in range(3):
        s = lay(band(tris, f * FLOOR, (f + 1) * FLOOR), -1, z, 'mason_rooms', (1, shift, 0), lambda x, y, s, f=f: np.array(tint[f]) * (0.62 if y < f * FLOOR + 0.02 else 1))
        s.t[..., 1] = (s.p[..., 1] - f * FLOOR + kind[f] * FLOOR) / HIGH
        out.append(s)
    return total(out)


def soot(w, sheet, uv, tint, z):
    """Smoke that came out of the openings."""
    out = []
    for a, b, _, y in w.holes:
        if w.s.at(w.front, (a + b) / 2, y + 0.7) and y < 9:
            dark, base = np.array(tint) * 0.3, np.array(tint)
            low, high = [(a, y), (b, y)], [(a - 0.12, y + 0.36), (b + 0.12, y + 0.36)]
            q = lay([(low[0], low[1], high[1]), (low[0], high[1], high[0])], 1, z, sheet, uv)
            q.c[:] = np.where(q.p[..., 1:2] < y + 0.1, dark, base)
            out.append(q)
    return out


def dressing(w, brick, seed):
    """Sills and lintels, one piece each."""
    out = []
    for a, b, lo, hi in w.holes:
        u, v = np.random.default_rng(seed + int(a * 10 + lo * 100) + 999).uniform(0, 2.5, 2)
        if lo > 0 and w.s.at(w.front, (a + b) / 2, lo - 0.2):
            out.append(box(a - 0.12, b + 0.12, lo - 0.10, lo + 0.02, T - 0.02, T + 0.09, 'mason_concrete', (u, v), skip='zy', colour=TRIM))
        if brick and all(w.s.at(w.front, x, hi + 0.3) for x in (a - 0.2, (a + b) / 2, b + 0.2)):
            out.append(quad((a - 0.2, hi, T + 0.012), (b + 0.2, hi, T + 0.012), (b + 0.2, hi + 0.24, T + 0.012), (a - 0.2, hi + 0.24, T + 0.012), 'mason_concrete', (u + 1.2, v + 1.2), colour=0.7))
    return out


def courses(w, brick):
    """Moulding along the foot of the upper floors."""
    out = []
    for y in (FLOOR, 2 * FLOOR):
        both = [(max(a, c), min(b, d)) for a, b in w.s.runs(w.front, y - 0.12) for c, d in w.s.runs(w.front, y + 0.08)]
        out += [box(a, b, y - 0.12, y + 0.08, T - 0.01, T + 0.08, 'mason_concrete', (0.3, 0.2), skip='z', colour=0.92 if brick else TRIM) for a, b in both if b - a > 0.4]
    return out


def hearth(x, foot, top):
    """Chimney breast with a fireplace on every storey."""
    out = [box(x - 0.62, x + 0.62, foot, top, -T - 0.34, -T + 0.01, 'mason_brick', (x, 0), skip='Zy', colour=(0.62, 0.58, 0.56))]
    for f in range(3):
        y, z = f * FLOOR + 0.05, -T - 0.345
        if y + 1.3 < top:
            face = lambda w, a, b, d, sheet, tone: quad((x + w, a, z - d), (x - w, a, z - d), (x - w, b, z - d), (x + w, b, z - d), sheet, colour=tone)
            out += [face(0.56, y, y + 1.12, 0.004, 'mason_concrete', TRIM), face(0.34, y, y + 0.72, 0.008, 'mason_concrete', 0.05)]
    return total(out)


def floor(w, y, seed):
    """What is left of the boards of an upper floor."""
    g = np.random.default_rng(seed)
    lo, k = SPOT['grey1']
    for x in g.permutation(np.arange(-2.2, 2.3, 0.4)):
        if min(height(w, q) for q in np.linspace(x - 0.95, x + 0.95, 9)) > y + 0.4:
            out = []
            for i in range(2):
                w, d = 0.95 - 0.25 * i, float(g.uniform(0.35, 0.8)) + 0.35 * (1 - i)
                a, b, z = x - w, x + w, -T - (0.02 if i == 0 else 0)
                out += [quad((a, y + 0.02 * i, -T + 0.01), (b, y + 0.02 * i, -T + 0.01), (b, y - 0.03 + 0.02 * i, -T - d), (a, y - 0.03 + 0.02 * i, -T - d), 'mason_timber', uv=[(0, lo), (0, lo + 4 * k), (d / 2.5, lo + 4 * k), (d / 2.5, lo)], along=(0, 0, -1), colour=0.55)]
                under = Soup(*(getattr(out[-1], n)[:, ::-1].copy() for n in 'pntcg'), out[-1].s)
                under.n[:] = (0, -1, 0)
                out.append(under.at(0, -0.03, 0).paint(0.5))
            return total(out)
    return Soup()


def shell(w, eps, sheet, uv, tint, brick, seed, fine):
    """Both leaves with their coats and broken faces; from further away one leaf."""
    s, tone = w.s, lambda x, y, k: np.array(tint) * earth(0.45, 0.5)(x, y, k)
    foot = lambda t: band(t, FOOT, 0.7) + band(t, 0.7, 99)
    raw = lambda x, y, k: 0.88 * earth(0.45, 0.5)(x, y, k)
    if not fine:
        l = s.loops(w.both, eps, 0.12)
        t = triangles(l)
        out = [papers(t, T, seed), lay(band(t, FOOT, 0), -1, T, 'mason_brick', (1, 0, 0), lambda x, y, k: 0.6), rims(l, -T, T)]
        if brick:
            return total(out + [lay(t, 1, T, sheet, uv, tone)])
        return total(out + [lay(t, 1, T, 'mason_brick', (1, 0.3, 0), raw), lay(triangles(s.loops(w.bare(w.front, seed + 5, 0.24) & w.both, eps, 0.3)), 1, T + 2 * COAT, sheet, uv, tone)])
    a, b = s.loops(w.front, eps), s.loops(w.back, eps)
    ta, tb = triangles(a), triangles(b)
    grow = lambda m: cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    only = lambda m, o: triangles(s.loops(grow(m & ~o) & m, eps, 0.01))
    out = [rims(a, 0, T), rims(b, -T, 0), lay(only(w.front, w.back), -1, 0, 'mason_brick', (1, 0.7, 0), lambda x, y, k: 0.7), lay(only(w.back, w.front), 1, 0, 'mason_brick', (1, 0.7, 0), lambda x, y, k: 0.7)]
    if brick:
        out.append(lay(foot(ta), 1, T, sheet, uv, tone))
    else:
        out += [lay(foot(ta), 1, T, 'mason_brick', (1, 0.3, 0), raw), lay(foot(triangles(s.loops(w.bare(w.front, seed + 5, 0.24), eps, 0.1))), 1, T + COAT, sheet, uv, tone)]
    coat = triangles(s.loops(w.bare(w.back, seed + 6, 0.2), eps * 1.3, 0.1))
    return total(out + [lay(tb, -1, T, 'mason_brick', (1, 0.3, 0), lambda x, y, k: 0.6), papers(coat, T + COAT, seed)])


def ruin(seed, kind, look, low=False):
    g = np.random.default_rng(seed)
    w = Wall(seed, kind, low, look == 'gable')
    w.tops = w.s.tops(w.both)
    brick = look in ('brick', 'pale', 'gable')
    sheet = 'mason_brick' if brick else 'mason_plaster'
    tint = {'brick': (0.95, 0.95, 0.95), 'pale': (1.0, 0.98, 0.92), 'gable': (0.82, 0.80, 0.80)}.get(look) or PAINT[look]
    uv = (1, g.uniform(0, 3), g.uniform(0, 2) if not brick else 2 * C * g.integers(17))
    heap, top = mound(W - 0.02, 1.35, 0.42 if low else 0.6, seed, 5, 3, u=(seed * 0.37, seed * 0.71), peak=-0.1)
    small, _ = mound(W - 0.02, 1.35, 0.42 if low else 0.6, seed, 3, 2, u=(seed * 0.37, seed * 0.71), peak=-0.1)
    near = shell(w, 0.06, sheet, uv, tint, brick, seed, True) + heap
    for eps in (0.12, 0.16, 0.2, 0.26, 0.34):
        mid = shell(w, eps, sheet, uv, tint, brick, seed, False)
        if len(mid) <= MID - 40:
            break
    sticks, shown = [], []
    for f in () if low else (1, 2):
        y = f * FLOOR - 0.15
        spots = [x for x in np.arange(-2.8, 2.9, 0.8) if min(height(w, x + d) for d in (-0.15, 0, 0.15)) > y + 0.45]
        g.shuffle(spots)
        for i, x in enumerate(spots[:4]):
            l = (1.5, 0.35, 0.8, 0.5)[i] * g.uniform(0.7, 1.2)
            sticks.append((i, stick((x, y, -T + 0.02), (g.normal(0, 0.05), -0.10 * g.random(), -1), l, 0.13, 0.19, 'char0' if l > 0.5 else 'beam0', seed + i)))
            if i == 0:
                shown.append(sticks[-1][1])
    sticks = [s for _, s in sorted(sticks, key=lambda q: q[0])]
    boards = [] if low else [s for f in (1, 2) if len(s := floor(w, f * FLOOR, seed + f))]
    bits = ['clump0', 'half0', 'brick1', 'clump1', 'brick2', 'flake0' if not brick else 'half1', 'brick3', 'half2', 'brick0']
    loose = [strew([b], 1, 0.4, 1.4, lambda x, z, m=m: top(x + m, z), seed + 3 + i, (1.0, 1.4), sink=0.2, tint=(0.8, 1.05)).at(m) for i, b in enumerate(bits) for m in [float(((i * 0.618 + 0.2) % 1 * 2 - 1) * (W - 0.7))]]
    trim, lines, smoke = dressing(w, brick, seed), [] if low else courses(w, brick), soot(w, sheet, uv, tint, T + 2 * COAT)
    side = -1.6 if height(w, -1.6) > height(w, 1.6) else 1.6
    extra = [hearth(side, FOOT, min(height(w, side + d) for d in (-0.6, 0, 0.6)) - 0.5)] if look == 'gable' else []
    return fit(near, extra + trim + lines + smoke + sticks[:2] + boards[:1] + loose[:2] + sticks[2:4] + loose[2:] + boards[1:] + sticks[4:], NEAR), fit(mid, [small] + extra + lines + trim + shown, MID), far(w, look, tint, brick, low)


def far(w, look, tint, brick, low):
    x, y = w.tops
    line = simple([(-W, max(0.6, float(y[4])))] + [(float(a), max(0.6, float(b))) for a, b in list(zip(x, y))[4:-4:4]] + [(W, max(0.6, float(y[-4])))], 8)
    t = strip([(-W, FOOT), (W, FOOT)], line)
    out = []
    for s in (1, -1):
        if look == 'gable' or low:
            sheet = 'mason_brick' if brick else 'mason_plaster'
            q = lay(t, s, T, sheet if s > 0 or look == 'gable' else 'mason_plaster', (1, 0, 0), lambda x, y, k: np.array(tint if k > 0 else (0.62, 0.58, 0.48)) * (0.8 if not low else 0.88))
        else:
            q = lay(t, s, T, 'mason_rooms', (1, 0, 0), lambda x, y, k: np.array(tint if k > 0 else (0.85, 0.82, 0.70)) * 0.95)
            i = 2 if s < 0 else 1 if brick else 0
            q.t[..., 0] = (i * 1.6 + np.clip((q.p[..., 0] + W) / 4, 0.01, 1.59)) / 6.4
            q.t[..., 1] = (2 * FLOOR + q.p[..., 1] / 9.8 * (HIGH - 2 * FLOOR)) / HIGH
        out.append(q)
    out += [quad((*p, T), (*q, T), (*q, -T), (*p, -T), 'mason_brick', colour=0.8) for p, q in zip(line, line[1:])]
    out += [quad((-W, FOOT, -T), (-W, FOOT, T), (*line[0], T), (*line[0], -T), 'mason_brick', colour=0.8), quad((W, FOOT, T), (W, FOOT, -T), (*line[-1], -T), (*line[-1], T), 'mason_brick', colour=0.8)]
    return total(out)


def fallen(seed, look, low=False):
    """Heap of the fallen wall: slabs that kept their plaster or paper, charred beams, bricks."""
    g = np.random.default_rng(seed)
    hz, high = (1.45, 0.26) if low else (1.6, 0.33)
    limit = 0.36 if low else 0.46
    heap, top = mound(W + 0.05, hz, high, seed, 7, 4, u=(seed * 0.37, seed * 0.71))
    small, _ = mound(W + 0.05, hz, high, seed, 4, 3, u=(seed * 0.37, seed * 0.71))
    brick = look in ('brick', 'pale', 'gable')
    near, mid = [heap], [small]
    for i in range(3 if not low else 2):
        r = blob(0, 0, g.uniform(0.6, 0.95), g.uniform(0.45, 0.7), 8, seed * 5 + i, 0.3)
        flip = i % 2
        sheet = 'mason_rooms' if flip else 'mason_brick' if brick else 'mason_plaster'
        x, z = (-2.0 + 2.0 * i if not low else -1.5 + 3 * i) + g.uniform(-0.3, 0.3), g.uniform(-0.6, 0.6)
        m = M(Ry(g.uniform(0, 6.28)) @ Rx(g.normal(0, 0.07)) @ Rz(g.normal(0, 0.07)) @ Rx(-math.pi / 2), x, max(0.12, top(x, z) - 0.06), z)
        d = 0.12
        face = lay(fan(r), 1, d, sheet, (1, g.uniform(0, 5), 1.9 if flip else g.uniform(0, 2)), lambda x, y, s: np.array(PAPER[seed % 6] if flip else (0.9,) * 3 if brick else PAINT[look]) * 0.92)
        rim = total([quad((p[0], p[1], d), (p[0], p[1], -d), (q[0], q[1], -d), (q[0], q[1], d), 'mason_brick', (p[0], 0.2), colour=0.85) for p, q in zip(r, r[1:] + r[:1])])
        near.append((face + rim).move(m))
        mid.append((face + rim.keep(np.arange(len(rim)) % 4 < 2) if i else face + rim).move(m))
    for i in range(3 if not low else 2):
        x, z, a, l = g.uniform(-2.4, 2.4), g.uniform(-0.8, 0.8), g.uniform(0, 6.28), g.uniform(1.0, 1.9)
        d = np.array([math.cos(a), g.uniform(0.0, 0.06), math.sin(a)])
        p = np.array([x, 0, z]) - d * l / 2
        s = stick((p[0], min(top(x, z) + 0.05, limit - 0.13), p[2]), d, l, 0.13, 0.17, 'char0' if i else 'beam1', seed + i, True)
        near.append(s)
        if i < 1:
            mid.append(s)
    bits = ['clump0', 'brick0', 'half0', 'clump1', 'brick1', 'half1', 'brick2', 'half2', 'brick3']
    loose = [strew([b], 1, 0.35, hz + 0.1, lambda x, z, m=m: top(x + m, z), seed + 3 + i, (1.0, 1.35), sink=0.2, limit=limit).at(m) for i, b in enumerate(bits * 2) for m in [float(((i * 0.618 + 0.2) % 1 * 2 - 1) * (W - 0.3))]]
    mid.append(strew(bits, 3, W, hz + 0.1, top, seed + 3, (1.2, 1.5), sink=0.2, limit=limit, plain=True))
    return fit(total(near), loose, 400), total(mid), mound(W + 0.05, hz + 0.05, high * 1.15, seed, 3, 3, u=(0.2, 0.5))[0]


SHARDS = [(0, 0), (1, 3), (2, 1), ('brick', 0), ('pale', 1), ('gable', 0), (3, 1), (4, 0), (5, 2), ('brick', 3), ('pale', 2), ('gable', 1)]
STUBS = [(0, 0), (1, 1), (3, 2), ('brick', 3), ('pale', 4), (4, 3), (5, 2), (2, 0), ('brick', 1), ('pale', 0)]


def build(kind):
    out = {}
    for i, (look, form) in enumerate(SHARDS if kind == 'shard' else STUBS):
        low = kind == 'stubwall'
        seed = 500 + 17 * i + (300 if low else 0)
        out[f'v{i}'], out[f'v{i}x'] = ruin(seed, form, look, low), fallen(seed, look, low)
    return out


if __name__ == '__main__':
    for kind in ('shard', 'stubwall'):
        models = build(kind)
        for n, l in models.items():
            print(f'{kind} {n:5}', ' / '.join(str(len(s)) for s in l), 'high', round(float(l[0].p[..., 1].max()), 2))
        if '--look' in sys.argv:
            import view
            out = hf.RAW.parent / 'look'
            n = 6 if kind == 'shard' else 5
            for name, eye, to in (('front', (3, 4, 21), (0, 3.4, 0)), ('rooms', (-3, 4, -21), (0, 3.4, 0))):
                view.draw(out / f'{kind}_{name}.jpg', total([models[f'v{i}'][0].at((i - (n - 1) / 2) * 7.4) for i in range(n)]), eye if kind == 'shard' else (eye[0], 2.6, eye[2] * 0.72), to if kind == 'shard' else (0, 1, 0), fov=52, size=(1600, 640))
            view.draw(out / f'{kind}_steps.jpg', total([models['v0'][1].at(-7.5, 0, -3), models['v0'][2].at(0, 0, -3), models['v3'][2].at(7.5, 0, -3), models['v0x'][0].at(-7.5, 0, 3), models['v0x'][1].at(0, 0, 3), models['v3x'][0].at(7.5, 0, 3)]), (0, 5, 19), (0, 2.2, 0), fov=45, size=(1600, 640))
        else:
            wl.finish(kind, models)
