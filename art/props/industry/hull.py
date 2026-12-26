"""Ship hulls: t from stern to bow, v from keel to rail. Starboard looks along -Y, port is its mirror picture."""
import math

import numpy as np
from container import iron_, strip
from shop import *  # noqa: F403

PORT = S(1, -1, 1)


class Hull:
    def __init__(self, L, B, D, rake, sheer):
        self.L, self.B, self.D, self.rake, self.sheer = L, B, D, rake, sheer

    def rail(self, t):
        return self.D + self.sheer * (smooth(.55, 1, t) ** 2 + .4 * (1 - smooth(0, .3, t)) ** 2)

    def skin(self, t, v):
        t, v = np.asarray(t, float), np.asarray(v, float)
        aft = 1 - smooth(0, .2, t)
        deck, keel = (1 - smooth(.62, 1, t) ** 2.1) * (1 - .3 * aft ** 2), (1 - smooth(.5, .97, t) ** 1.2) * (1 - aft) * .94
        w = keel + (deck - keel) * np.clip(v * 1.25 - .06, 0, 1) ** .75
        bilge = np.sqrt(np.clip(v / .16, 0, 1))
        x0, x1 = -self.L + self.rake * .35 * (1 - v), self.L - self.rake * (1 - v) ** 1.4
        return np.c_[x0 + (x1 - x0) * t, -self.B * w * (.25 + .75 * bilge), v * self.rail(t)]

    def at(self, t, v):
        return Vector(self.skin([t], [v])[0])


def both(s, g, mat, lods, share, res=1.0, angle=40):
    s.put(g, mat, lods, share, res, angle)
    s.put(g.at(PORT), mat, lods, share, res, angle)


def shell(s, h, bands, nu, tile, t0=0.0, t1=1.0, thick=0.0):
    """bands = [(v0, v1, rows for the steps, material, share, res), ...]"""
    k_ = nu[s.lod + 1]
    for a, b, rows_, mat, share, res in bands:
        n = rows_[s.lod + 1]
        size = (2 * h.L * (t1 - t0), max(.05, (b - a) * h.D * (1.25 if a < .2 else 1)))
        both(s, sheet(lambda u, w: h.skin(t0 + (t1 - t0) * u, a + (b - a) * w), k_, n, size, thick=thick, tile=(tile, 1), rim=False), mat, 3, share, res, 50)


def decking(s, h, down, nu, tile, planks, inner, share, r0=0.0, r1=1.0, res=(.35, .5), cap=None, far=False):
    k_ = nu[s.lod + 1]
    t0, t1, nodes = max(.005, r0), min(.985, r1), np.linspace(r0, r1, k_ + 1)
    rim_ = h.skin(nodes, 0 * nodes + 1)
    t = lambda u: np.clip(r0 + (r1 - r0) * u, t0, t1)
    edge = lambda u: np.c_[tuple(np.interp(t(u), nodes, rim_[:, i]) for i in range(3))]
    wide = lambda u: np.maximum(.02, -edge(u)[:, 1] - .10)
    long = 2 * h.L * (t1 - t0)
    both(s, sheet(lambda u, w: np.c_[edge(u)[:, 0], -wide(u) * (1 - w), h.rail(t(u)) - down], k_, 1, (long, h.B), tile=(tile, 1)), planks, 3, share + 'deck', res[0])
    both(s, sheet(lambda u, w: np.c_[edge(u)[:, 0], -wide(u), h.rail(t(u)) - down * w], k_, 1, (long, down), tile=(tile, 1)), inner, 3, share + 'bul', res[1])
    if t0 < .1:
        e, y = edge(np.zeros(1))[0], float(wide(np.zeros(1))[0])
        s.put(sheet(lambda u, w: np.c_[0 * u + e[0] + .06, (2 * u - 1) * y, float(h.rail(t0)) - down * (1 - w)], 1, 1), inner, 3, share + 'aft', res[1])
    if t1 > .9:
        g, y1 = edge(np.ones(1))[0], float(wide(np.ones(1))[0])
        s.put(sheet(lambda u, w: np.c_[0 * u + g[0] - .02, (1 - 2 * u) * y1, float(h.rail(t1)) - down * (1 - w)], 1, 1), inner, 3, share + 'bow', res[1])
    if s.lod < 2 or far:
        c = cap or .22
        if t0 < .1:
            s.put(sheet(lambda u, w: np.c_[rim_[0, 0] + (e[0] + .06 - rim_[0, 0]) * u, (2 * w - 1) * -rim_[0, 1], 0 * u + float(h.rail(r0))], 1, 1), inner, 3, share + 'aftcap', res[1])
        both(s, sheet(lambda u, w: np.c_[edge(u)[:, 0], edge(u)[:, 1] - c * .3 + c * w * np.minimum(1, wide(u) / c), h.rail(t(u))], k_, 1, (long, c), tile=(tile, 1)), inner, 3, share + 'cap', res[1])



def lining(s, h, bands, nu, r0, r1, n, end, mat):
    """Inside of the plating next to a torn end; end = 1 at the bow side of the piece, else 0."""
    k_, m = nu[s.lod + 1], n[s.lod + 1]
    a0 = (k_ - m) / k_ if end else 0
    for a, b, rows_, *_ in bands:
        both(s, sheet(lambda u, w: h.skin(r0 + (r1 - r0) * (a0 + u * m / k_), a + (b - a) * w) * np.array([1, .982, 1]) + np.array([0, 0, .05]), m, rows_[s.lod + 1]).back(), mat, 3, 'lining', .2, 50)


def transom(s, h, bands, share='trans'):
    for i, (a, b, rows_, mat, _, _r) in enumerate(bands):
        n = max(1, rows_[s.lod + 1] - 1)

        def f(u, w):
            p = h.skin(0 * u, a + (b - a) * w)
            return np.c_[p[:, 0], p[:, 1] * -(1 - 2 * u) * -1, p[:, 2]]
        s.put(sheet(f, 2, n).back(), mat, 3, f'{share}{i}', .6, 50)


def slab(s, x, y, z, sx, sy, t, mat, share, lods=3, res=1.0, tile=(2, 2), under=True, rim=None, far=False):
    """Flat deck whose top is at z; the picture of its top repeats, mirrored."""
    a, b = tile if s.lod < 2 else (1, 1)
    top = sheet(lambda u, w: np.c_[x + (u - .5) * sx, y + (w - .5) * sy, 0 * u + z], a, b, (sx, sy), tile=(a, b))
    s.put(top, mat, lods, share, res)
    if under:
        s.put(top.back().map(lambda v: v - np.array([0, 0, t])), mat, lods if far else min(lods, 2), share, res)
    for turn, long, off in ((0, sx, sy / 2), (180, sx, sy / 2), (90, sy, sx / 2), (-90, sy, sx / 2)):
        s.put(strip([(0, -t), (0, 0)], [0, 1], long, a).at(T(x, y, z), R('Z', turn), T(-long / 2, -off, 0)), rim or mat, lods if t > .3 or far else min(lods, 2), share + 'r', res)


def tyre(s, p, n=(0, -1, 0), r=.24, t=.09, share='tyre'):
    prof = [(r - t, -.02), (r - t, .08), (r, .17), (r + t, .10), (r + t, -.02)] if s.lod < 0 else [(r - t, 0), (r, .16), (r + t, 0)]
    s.put(lathe(prof[::-1], 24 if s.lod < 0 else 8).at(facing(p, n)), rubber(), 1, share, 1, 60, lone=True)
