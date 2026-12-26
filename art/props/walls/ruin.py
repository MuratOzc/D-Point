"""Kinds shard and stubwall: what still stands of burnt-out houses. Street side +z; behind it the rooms, storey by storey. python art/props/walls/ruin.py [--look]"""
import json
import math
import sys

import numpy as np

import hf
import wl
from wl import C, M, SPOT, Rx, Ry, Rz, Soup, blob, box, earth, fan, fit, jag, lay, mound, quad, ring, simple, stick, strew, strip, total

W, T, FLOOR, FOOT, HIGH = 3.2, 0.23, 3.25, -1.0, 7.8
PAINT = [(0.90, 0.76, 0.52), (0.84, 0.60, 0.46), (0.70, 0.73, 0.61), (0.86, 0.80, 0.67), (0.84, 0.63, 0.35), (0.66, 0.72, 0.71)]
PAPER = [(0.80, 0.86, 0.68), (0.98, 0.82, 0.62), (0.86, 0.66, 0.60), (0.70, 0.80, 0.84), (1.0, 0.92, 0.70), (0.90, 0.76, 0.78)]
TRIM = (0.92, 0.88, 0.80)
WINDOW, SHOP, DOOR = (0.575, 0.95, 2.70), (1.15, 0.50, 2.60), (0.62, FOOT, 2.55)


class Cell:
    """One window axis of one storey: x0..x1, y0..y1, its opening and its broken upper edge (left to right), if any."""

    def __init__(self, x0, x1, y0, y1, hole=None, top=None):
        self.x0, self.x1, self.y0, self.y1, self.hole, self.top = x0, x1, y0, y1, hole, top

    def tris(self, few=0):
        low = [(self.x0, self.y0), (self.x1, self.y0)]
        high = self.line(few)
        if self.hole:
            a, b, c, d = self.hole
            if c <= self.y0 + 1e-6:
                return strip([(self.x0, self.y0), (a, self.y0)], [(self.x0, high[0][1]), (a, d)]) + strip([(b, self.y0), (self.x1, self.y0)], [(b, d), (self.x1, high[-1][1])]) + strip([(a, d), (b, d)], high)
            return ring(low + high[::-1], [(a, c), (b, c), (b, d), (a, d)])
        if self.top and len(high) > 2:
            low = sorted({(x, self.y0) for x in [self.x0, self.x1] + [p[0] for p in high[2:-2:3]]})
        return strip(low, high)

    def line(self, few=0):
        """Upper edge, all of it or `few` points."""
        if not self.top:
            return [(self.x0, self.y1), (self.x1, self.y1)]
        return simple(self.top, few - 1 if self.hole else few) if few else self.top


def layout(seed, kind):
    """Cells of a ruin. kind: 0 the left half stands higher, 1 the right, 2 both to the second floor, 3 a tooth with the window torn open."""
    g = np.random.default_rng(seed)
    cells = []

    def hole(col, f, form=WINDOW):
        x = -1.6 + 3.2 * col
        return x - form[0], x + form[0], f * FLOOR + form[1] if form[1] > 0 else FOOT, f * FLOOR + form[2]
    high = [(2.62, 1.55), (2.75, 2.25), (1.95, 1.75), (2.85, 1.15)][kind]
    for col in (0, 1):
        lv = high[col if g.random() < 0.5 or kind == 2 else col] * FLOOR
        x0, x1 = -W + col * W, col * W
        other = high[1 - col] * FLOOR
        for f in range(3):
            y0, y1 = f * FLOOR if f else FOOT, (f + 1) * FLOOR
            if lv > y1 + 0.3:
                cells.append(Cell(x0, x1, y0, y1, hole(col, f)))
                continue
            inner = min(max(min(lv, other + 0.4), y0 + 0.35), HIGH + 2) if f * FLOOR < other else f * FLOOR + 0.35
            outer = lv
            if f == 2 or lv > f * FLOOR + 3.05:
                a, b = (outer, max(inner, lv - 0.7)) if col == 0 else (max(inner, lv - 0.7), outer)
                cells.append(Cell(x0, x1, y0, y1, None, None))
                c = cells[-1]
                if min(a, b) > f * FLOOR + 3.0:
                    c.hole = hole(col, f)
                    c.top = jag((x0, a), (x1, b), 6, seed + col * 5 + f)
                    c.top = [(x, max(y, f * FLOOR + 2.95)) for x, y in c.top]
                    break
                cells.pop()
            hx0, hx1, sill, lintel = hole(col, f)
            up, low = max(lv, f * FLOOR + 1.3), f * FLOOR + float(g.uniform(0.95, 1.9))
            left, right = (up, low) if col == 0 else (low, up)
            top = jag((x0, left), (hx0, left - 0.25), 2, seed + col * 9 + f) + [(hx0 + 0.001, sill), (hx1 - 0.001, sill)] + jag((hx1, right - 0.2), (x1, right), 2, seed + col * 9 + f + 1)
            cells.append(Cell(x0, x1, y0, y1, None, top))
            break
    return cells


def low_layout(seed, kind):
    """One storey, broken off through the openings."""
    g = np.random.default_rng(seed)
    out = []
    for col in (0, 1):
        x0, x1, c = -W + col * W, col * W, -1.6 + 3.2 * col
        form = DOOR if (kind == 1 and col == 0) else SHOP if kind == 2 else WINDOW
        a, b, sill = c - form[0], c + form[0], max(form[1], FOOT)
        y = [float(g.uniform(1.5, 3.35)), float(g.uniform(1.0, 3.1))]
        mid = 2.2 if col == 0 else out[0].top[-1][1]
        l, r = (y[0], mid) if col == 0 else (mid, y[1])
        if kind == 3 and col == 0:
            out.append(Cell(x0, x1, FOOT, 3.4, (a, b, sill, form[2]), [(x, max(v, form[2] + 0.2)) for x, v in jag((x0, 3.35), (x1, 3.0), 6, seed)]))
            continue
        if kind == 4:
            out.append(Cell(x0, x1, FOOT, 3.4, None, jag((x0, l), (x1, r), 7, seed + col)))
            continue
        top = jag((x0, l), (a, l - g.uniform(0.0, 0.5)), 2, seed + col) + [(a + 0.001, sill + 0.001), (b - 0.001, sill + 0.001)] + jag((b, r - g.uniform(0.0, 0.5)), (x1, r), 2, seed + col + 7)
        out.append(Cell(x0, x1, FOOT, 3.4, None, top))
    return out


def cut(p, q, tone, sheet='mason_brick'):
    """Face across the thickness of the wall from p to q."""
    return quad((p[0], p[1], T), (q[0], q[1], T), (q[0], q[1], -T), (p[0], p[1], -T), sheet, (p[0] + p[1], 0.2), (0, 0, 1) if abs(q[1] - p[1]) > abs(q[0] - p[0]) else (1, 0, 0), colour=tone)


def rims(cells, few=0):
    """Broken tops, reveals and outer ends."""
    out, ends = [], {}
    for c in cells:
        if c.top:
            l = c.line(few)
            out += [cut(p, q, 0.85) for p, q in zip(l, l[1:]) if not (p[1] <= FOOT + 0.01 and q[1] <= FOOT + 0.01)]
        if c.hole:
            a, b, lo, hi = c.hole
            out += [cut((a, hi), (a, lo), 0.7), cut((b, lo), (b, hi), 0.7)]
            if not few:
                out += [cut((b, hi), (a, hi), 0.45)] + ([cut((a, lo), (b, lo), 0.9)] if lo > FOOT else [])
        l = c.line()
        for x, y, s in ((c.x0, l[0][1], -1), (c.x1, l[-1][1], 1)):
            ends.setdefault(round(x, 3), {}).setdefault(s, []).append((c.y0, y))
    for x, d in ends.items():
        t = {s: max((b for _, b in d.get(s, [])), default=FOOT) for s in (1, -1)}
        for s in (1, -1):
            if t[s] > t[-s] + 0.02:
                p, q = (x, t[-s]), (x, t[s])
                out.append(cut(q, p, 0.8) if s > 0 else cut(p, q, 0.8)) if s > 0 else out.append(cut(p, q, 0.8))
    return total(out)


def front(cells, few, sheet, uv, tint, seed):
    """Street side: soot over the openings, damp below, plaster gone along the broken edge."""
    holes = [c.hole for c in cells if c.hole]
    damp = earth(0.45, 0.5)

    def tone(x, y, s):
        k = 1.0
        for a, b, lo, hi in holes:
            if a - 0.1 < x < b + 0.1 and abs(y - hi) < 0.1:
                k = 0.34
            elif a - 0.1 < x < b + 0.1 and abs(y - lo) < 0.1:
                k = 0.85
        return np.array(tint) * damp(x, y, s) * k
    out = []
    for c in cells:
        t = c.tris(few)
        if sheet == 'mason_plaster' and c.top:
            l = c.line(few)
            g = np.random.default_rng(seed + int(c.y0 * 10) + int(c.x0 * 7))
            edge = [(x, max(c.y0 + 0.05, min(y, *[q[1] + 0.35 for q in l[max(0, i - 1):i + 2]]) - (0.18 + 0.16 * g.random()))) for i, (x, y) in enumerate(l)]
            if c.hole:
                edge = [(x, max(y, c.hole[3] + 0.04)) for x, y in edge]
            down = Cell(c.x0, c.x1, c.y0, c.y1, c.hole, edge)
            t = ring([(c.x0, c.y0), (c.x1, c.y0)] + edge[::-1], [(c.hole[0], c.hole[2]), (c.hole[1], c.hole[2]), (c.hole[1], c.hole[3]), (c.hole[0], c.hole[3])]) if c.hole and c.hole[2] > c.y0 else down.tris() if not c.hole else t
            if not c.hole or c.hole[2] > c.y0:
                band = [tri for p, q, r, s in zip(edge, edge[1:], l[1:], l) for tri in ((p, q, r), (p, r, s))]
                out.append(lay(band, 1, T, 'mason_brick', (1, 0.3, 0), lambda x, y, s: 0.85))
        out.append(lay(t, 1, T, sheet, uv, tone))
    return total(out)


def rooms(cells, few, seed):
    """Room side: another paper on every storey."""
    g = np.random.default_rng(seed)
    kind, tint, shift = g.integers(0, 2, 4), [PAPER[i] for i in g.permutation(6)], g.uniform(0, 6.4)
    if kind[0] == kind[1]:
        kind[1] = 1 - kind[0]
    out = []
    for c in cells:
        f = max(0, round(c.y0 / FLOOR)) if c.y0 > 0 else 0
        t = c.tris(few)
        if f == 0:
            foot = strip([(c.x0, FOOT), (c.x1, FOOT)], [(c.x0, 0.0), (c.x1, 0.0)]) if not c.hole or c.hole[2] > FOOT else []
            out.append(lay(foot, -1, T, 'mason_brick', (1, shift, 0), lambda x, y, s: 0.6))
            up = Cell(c.x0, c.x1, 0.0, c.y1, c.hole and (*c.hole[:2], max(c.hole[2], 0.0), c.hole[3]), c.top and [(x, max(y, 0.0)) for x, y in c.top])
            t = up.tris(few)
        s = lay(t, -1, T, 'mason_rooms', (1, shift, 0), lambda x, y, s, f=f: np.array(tint[f]) * (0.62 if y < f * FLOOR + 0.02 else 1))
        y = s.p[..., 1] - f * FLOOR
        s.t[..., 1] = (y + kind[f] * FLOOR) / HIGH
        out.append(s)
    return total(out)


def height(cells, x):
    """Top of the ruin at x."""
    y = FOOT
    for c in cells:
        if c.x0 <= x <= c.x1:
            l = c.line()
            y = max(y, float(np.interp(x, [p[0] for p in l], [p[1] for p in l])))
    return y


def dressing(cells, brick, seed):
    """Sills and lintels, one piece each."""
    out = []
    for c in cells:
        if not c.hole or c.hole[2] <= 0:
            continue
        a, b, lo, hi = c.hole
        u, v = np.random.default_rng(seed + int(a * 10 + lo * 100) + 999).uniform(0, 2.5, 2)
        out.append(box(a - 0.12, b + 0.12, lo - 0.10, lo + 0.02, T - 0.02, T + 0.09, 'mason_concrete', (u, v), skip='zy', colour=TRIM))
        if hi + 0.3 < min(p[1] for p in c.line()):
            out.append(quad((a - 0.2, hi, T + 0.012), (b + 0.2, hi, T + 0.012), (b + 0.2, hi + 0.24, T + 0.012), (a - 0.2, hi + 0.24, T + 0.012), 'mason_concrete', (u + 1.2, v + 1.2), colour=[(0.4, 0.38, 0.35)] * 2 + [(0.62, 0.6, 0.55)] * 2 if not brick else 0.7))
    return out


def courses(cells, brick, step):
    """Moulding along the foot of the upper floors."""
    out = []
    for f in (1, 2):
        run = [(c.x0, c.x1) for c in cells if abs(c.y0 - f * FLOOR) < 0.01 and min(p[1] for p in c.line()) > c.y0 + 0.12]
        if len(run) == 2:
            run = [(-W, W)]
        for a, b in run:
            y, tone = f * FLOOR, 0.92 if brick else TRIM
            if step:
                out.append(quad((a, y - 0.12, T + 0.01), (b, y - 0.12, T + 0.01), (b, y + 0.08, T + 0.01), (a, y + 0.08, T + 0.01), 'mason_concrete', (0.3, 0.2), colour=tone))
            else:
                out.append(box(a, b, y - 0.12, y + 0.08, T - 0.01, T + 0.08, 'mason_concrete', (0.3, 0.2), skip='z', colour=tone))
    return out


def bare(cells, tint, seed, step):
    """Places where the plaster has come off the bricks."""
    g, out = np.random.default_rng(seed + 77), []
    clear = lambda p: any(c.x0 - 0.01 <= p[0] <= c.x1 + 0.01 and c.y0 <= p[1] and height([c], p[0]) > p[1] + 0.35 and not (c.hole and c.hole[0] - 0.14 < p[0] < c.hole[1] + 0.14 and c.hole[2] - 0.14 < p[1] < c.hole[3] + 0.3) for c in cells) and min(abs(p[1] - FLOOR), abs(p[1] - 2 * FLOOR)) > 0.16
    for _ in range(300):
        x, y, a, b = g.uniform(-W + 0.4, W - 0.4), g.uniform(0.1, 6.5), g.uniform(0.28, 0.75), g.uniform(0.3, 0.6)
        r = blob(x, y, a, b, 9, int(g.integers(1 << 30)), 0.28)
        if all(clear(p) for p in r) and all(math.hypot(x - q[0], (y - q[1]) * 0.6) > 1.0 for q in [o[1] for o in out]):
            edge = [(x + (p - x) * 1.13 + 0.02, y + (q - y) * 1.13 + 0.03) for p, q in r]
            s = lay(fan(r[::2] if step else r), 1, T + 0.012, 'mason_brick', (1, 0.3, 0), lambda x, y, s: 0.95)
            if not step:
                s = lay(fan(edge), 1, T + 0.006, 'mason_plaster', (1, 1.1, 0.4), lambda x, y, s: np.minimum(1, np.array(tint) * 1.12)) + s
            out.append((s, (x, y)))
            if len(out) == 3:
                break
    return [s for s, _ in out]


def hearth(x, foot, top):
    """Chimney breast with a fireplace on every storey."""
    out = [box(x - 0.62, x + 0.62, foot, top, -T - 0.34, -T + 0.01, 'mason_brick', (x, 0), skip='Zy', colour=(0.62, 0.58, 0.56))]
    for f in range(3):
        y, z = f * FLOOR + 0.05, -T - 0.345
        if y + 1.3 < top:
            face = lambda w, a, b, d, sheet, tone: quad((x + w, a, z - d), (x - w, a, z - d), (x - w, b, z - d), (x + w, b, z - d), sheet, colour=tone)
            out += [face(0.56, y, y + 1.12, 0.004, 'mason_concrete', TRIM), face(0.34, y, y + 0.72, 0.008, 'mason_concrete', 0.05)]
    return total(out)


def floor(cells, y, seed):
    """What is left of the boards of an upper floor."""
    g = np.random.default_rng(seed)
    lo, k = SPOT['grey1']
    for x in g.permutation(np.arange(-2.2, 2.3, 0.4)):
        if min(height(cells, q) for q in np.linspace(x - 0.95, x + 0.95, 9)) > y + 0.4:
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


def ruin(seed, kind, look, low=False):
    g = np.random.default_rng(seed)
    cells = low_layout(seed, kind) if low else layout(seed, kind)
    brick = look in ('brick', 'pale', 'gable')
    if look == 'gable':
        for c in cells:
            if c.top and not c.hole:
                c.top = jag(c.top[0], c.top[-1], 6, seed + int(c.x0 * 3))
            c.hole = None
    sheet = 'mason_brick' if brick else 'mason_plaster'
    tint = {'brick': (0.95, 0.95, 0.95), 'pale': (1.0, 0.98, 0.92), 'gable': (0.82, 0.80, 0.80)}.get(look) or PAINT[look]
    uv = (1, g.uniform(0, 3), g.uniform(0, 2) if not brick else 2 * C * g.integers(17))
    heap, top = mound(W - 0.02, 1.35, 0.42 if low else 0.6, seed, 5, 3, u=(seed * 0.37, seed * 0.71), peak=-0.1)
    small, _ = mound(W - 0.02, 1.35, 0.42 if low else 0.6, seed, 3, 2, u=(seed * 0.37, seed * 0.71), peak=-0.1)
    near = total([front(cells, 0, sheet, uv, tint, seed), rooms(cells, 0, seed), rims(cells), heap])
    for few in (5, 4, 3):
        mid = total([front(cells, few, sheet, uv, tint, seed) if low else lay([t for c in cells for t in c.tris(few)], 1, T, sheet, uv, lambda x, y, s: np.array(tint) * earth(0.45, 0.5)(x, y, s) * 0.92), rooms(cells, few, seed), rims(cells, few)])
        sills = [cut((c.hole[0], c.hole[2]), (c.hole[1], c.hole[2]), 0.9) for c in cells if c.hole and c.hole[2] > FOOT]
        if len(mid) + len(small) + 2 * len(sills) <= 120:
            break
    sticks, shown = [], []
    for f in () if low else (1, 2):
        y = f * FLOOR - 0.15
        spots = [x for x in np.arange(-2.8, 2.9, 0.8) if min(height(cells, x + d) for d in (-0.15, 0, 0.15)) > y + 0.45]
        g.shuffle(spots)
        for i, x in enumerate(spots[:3]):
            l = (1.5, 0.35, 0.8)[i] * g.uniform(0.7, 1.2)
            sticks.append((i, stick((x, y, -T + 0.02), (g.normal(0, 0.05), -0.10 * g.random(), -1), l, 0.13, 0.19, 'char0' if l > 0.5 else 'beam0', seed + i)))
            if i == 0:
                shown.append(sticks[-1][1])
    sticks = [s for _, s in sorted(sticks, key=lambda q: q[0])]
    boards = [] if low else [s for f in (1, 2) if len(s := floor(cells, f * FLOOR, seed + f))]
    bits = ['clump0', 'half0', 'brick1', 'clump1', 'brick2', 'flake0' if not brick else 'half1', 'brick3', 'half2', 'brick0']
    loose = [strew([b], 1, 0.4, 1.4, lambda x, z, m=m: top(x + m, z), seed + 3 + i, (1.0, 1.4), sink=0.2, tint=(0.8, 1.05)).at(m) for i, b in enumerate(bits) for m in [float(((i * 0.618 + 0.2) % 1 * 2 - 1) * (W - 0.7))]]
    trim = dressing(cells, brick, seed)
    extra = [hearth(g.choice([-1.6, 1.6]) if kind == 2 else -1.6 if height(cells, -1.6) > height(cells, 1.6) else 1.6, FOOT, max(height(cells, -1.6), height(cells, 1.6)) - 0.7)] if look == 'gable' else []
    lines, spots = [[] if low else courses(cells, brick, i) for i in (0, 1)], [[] if brick else bare(cells, tint, seed, i) for i in (0, 1)]
    return fit(near, extra + trim[:2] + lines[0] + spots[0][:2] + sticks[:2] + boards[:1] + loose[:2] + trim[2:] + spots[0][2:] + sticks[2:4] + loose[2:] + boards[1:] + sticks[4:], 400), fit(mid, [small] + sills + extra + lines[1] + shown + spots[1], 120), far(seed, cells, look, tint, brick, low)


def far(seed, cells, look, tint, brick, low):
    line = []
    for c in sorted((c for c in cells if c.top or all(o.y0 <= c.y0 for o in cells if o.x0 == c.x0)), key=lambda c: c.x0):
        line += [(x, max(0.6, y)) for x, y in c.line()]
    line = simple(line, 5)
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
