"""Paints and pieces that the machines of city, valley and snow share."""
import math

import numpy as np
from container import strip
from shop import *  # noqa: F403

DUST = (.30, .26, .20, 1)


def coat(c, **kw):
    kw = {'rust': .36, 'wear': .40, 'streak': .6, 'dusty': .3, 'dust': DUST, **kw}
    return steel(hexa(c), **kw)


def black():
    return coat(0x24282b, rust=.30, wear=.32, oil=.12)


def iron():
    return rusty(.75, dusty=.25, dust=DUST)


def dark():
    return plain((.016, .015, .014, 1), .8, dusty=.1, dust=DUST)


def coal():
    return plain((.022, .021, .021, 1), .55, spread=.8, scale=7, bump=1.0, dusty=.05, dust=DUST)


def charred(paint=None):
    return burnt(.45, .4, paint=hexa(paint) if paint else None)


def heap(s, x, y, z, long, wide, high, share='@coal', mat=None, n=((60, 20), (10, 4), (5, 2), (2, 2)), seed=0.0, lods=3):
    """Coal or gravel, highest along the middle."""
    nu, nv = n[s.lod + 1]

    def f(u, w):
        a = 1 - 2 * w
        lump = .06 * np.sin(u * long * 9 + w * 13) * np.sin(w * 31 + u * 17) * (s.lod < 0)
        return np.c_[x + (u - .5) * long, y - a * wide / 2, z + high * (1 - a * a * .9) * np.minimum(1, 7 * u * (1 - u) + .15) * (.8 + .3 * np.sin(u * long * 1.3 + seed)) + lump]
    s.put(sheet(f, nu, nv, (long, wide)), mat or coal(), lods, share, .6, 60)


def round_x(s, x0, x1, y, z, r, mat, share, n=(56, 16, 9, 6), tile=1, lods=3, res=1.0, r1=None):
    """Drum along X whose two halves are mirror pictures."""
    k_ = n[s.lod + 1]
    tile = tile if s.lod < 2 else 1
    r1 = r1 or r
    ring = lambda t: [(x0 + (x1 - x0) * t, y + math.sin(q) * (r + (r1 - r) * t), z - math.cos(q) * (r + (r1 - r) * t)) for q in np.linspace(0, TAU, k_ + 1)[:-1]]
    s.put(loft([ring(i / tile) for i in range(tile + 1)], [fold(i / k_ * 2) for i in range(k_ + 1)], PI * max(r, r1), x1 - x0, tile, caps=(False, False)), mat, lods, share, res, 45)


def wheel(s, x, y, r, d, mat, share, spokes=11, w=.13, weight=False):
    """Railway wheel; its spokes are only in the picture. d = side it looks at."""
    m = facing((x, d * y, r), (0, d, 0))
    n = (40, 14, 8, 5)[s.lod + 1]
    s.put(lathe([(r, 0), (r * .84, 0), (r * .84, -.09), (0, -.09)] if s.lod < 0 else [(r, 0), (0, 0)], n).at(m), mat, 3, share, 1.0, 30)
    s.put(lathe([(r, -w), (r, 0)], n).at(m), iron(), 2, '@tread', .8)
    s.put(lathe([(0, -w), (r, -w)], n).at(m), mat, 3, share + 'b', .4)
    if s.lod < 0:
        s.detail(total([box(r * .5, 0, -.045, r * .72, r * .10, .07).at(R('Z', a)) for a in np.linspace(0, 360, spokes + 1)[:-1]]).at(m), mat)
        s.detail(lathe([(r * .24, -.09), (r * .22, .0), (r * .10, .015), (0, .015)], 20).at(m), iron())
        if weight:
            s.detail(plate([(math.cos(a) * r * .83, math.sin(a) * r * .83, -.02) for a in np.linspace(.7, PI - .7, 12)], .07).at(m), mat)
        s.detail(lathe([(r * .99, -.02), (r * .86, .004), (r * .84, -.01)], 40).at(m), iron())


def hole(s, p, n, r, turn=0.0, lods=2):
    """Shell hole: petals of metal around black."""
    m = facing(p, n) @ R('Z', turn)
    k_ = (14, 7, 5, 5)[s.lod + 1]
    a = np.linspace(0, TAU, k_ + 1)[:-1]
    s.put(lathe([(r, .012), (0, .012)], k_).at(m), burnt(1, 0), lods, '@hole', 1.5)
    if s.lod < 1:
        v = [(math.cos(q) * r * .92, math.sin(q) * r * .92, .012) for q in a] + [(math.cos(q + .2) * r * (1.25 + .3 * rnd(i, 3)), math.sin(q + .2) * r * (1.25 + .3 * rnd(i, 3)), .06 + .10 * rnd(i, 5) * r / .2) for i, q in enumerate(a)]
        f = [(i, (i + 1) % k_, k_ + i) for i in range(k_)]
        g = Geo(np.array(v), f, [[(0, 0), (1, 0), (.5, 1)]] * k_, [0] * k_, [(r * .8, r * .5)])
        s.put((g + g.back().map(lambda q: q - np.array([0, 0, .004]))).merged().at(m), charred(), 1, '@petal', 1.5)


def windows(s, m, at, w, h, frame, glass=None, bars=1):
    """Drawn on a wall whose frame is m: X along, Z up, -Y outwards."""
    for x, z in at:
        s.detail(box(x, .0, z, w + .10, .045, h + .10).at(m), frame)
        s.detail(box(x, -.016, z, w, .03, h).at(m), glass or pane())
        for i in range(1, bars + 1):
            s.detail(box(x - w / 2 + w * i / (bars + 1), -.028, z, .03, .025, h).at(m), frame)


def rim(s, m, w, h, mat, share, t=.06, lods=2):
    """Upper edge of a wall with the frame m and the thickness t."""
    s.put(strip([(min(0, t), h), (max(0, t), h)], [0, 1], w).at(m), mat, lods, share)


def wall(s, m, w, h, mat, share, lods=3, res=1.0, wave=0.0):
    """Flat wall, or one of corrugated sheet; m as for `windows`."""
    if s.lod < 0 and wave:
        n = max(8, round(w / .02))
        g = sheet(lambda u, q: np.c_[u * w, -wave + wave * np.sin(u * w / .09 * TAU / 1.0), q * h], n, 1, (w, h))
    else:
        g = strip([(0, 0), (0, h)], [0, 1], w)
    s.put(g.at(m), mat, lods, share, res, 40)


def cabin(s, m, L, W, H, mats, shares, lods=3, res=1.0, waves=(0, 0, 0, 0)):
    """Four walls around the frame m (middle of the floor): -Y, +Y, +X, -X."""
    out = []
    for (turn, long, off), mat, share, w in zip(((0, L, W / 2), (180, L, W / 2), (90, W, L / 2), (-90, W, L / 2)), mats, shares, waves):
        q = m @ R('Z', turn) @ T(-long / 2, -off, 0)
        wall(s, q, long, H, mat, share, lods, res, w)
        out.append(q)
    return out
