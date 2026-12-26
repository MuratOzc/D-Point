import math

import numpy as np
from oil import *  # noqa: F403

H, NECK = 26.0, .62 * 26.0
LOOKS = ((1.45, 1.04, 'C-101'), (1.1, 1.1, 'C-102'))
DECKS = ((.30, -30, 200), (.56, 70, 320), (.80, 180, 430), (.965, 0, 360))


def shell(s, v, sub=1):
    r, top, _ = LOOKS[v]
    paint = steel(CREAM, rust=.34, wear=.24, streak=.9, dusty=.25) if v != 1 else steel(SILVER, rust=.36, wear=.34, streak=.85, dusty=.25)
    key = 'silver' if v == 1 else 'cream'
    drum(s, r, r, 1.9, NECK - .9 if v == 0 else H - .7, paint, key, 4 if v == 0 else 6, sub, res=.55)
    if v == 0:
        drum(s, r, top, NECK - .9, NECK, paint, 'cone', res=.5, sub=sub)
        drum(s, top, top, NECK, H - .7, paint, key, 3, sub, res=.55)
    for z in np.arange(1.95, H - .8, 1.18):
        hoop(s, r if v or z < NECK - .9 else top, z, paint, .02, .006)
    s.put(lathe([(top, H - .7), (top * .86, H - .32), (top * .5, H - .08), (0, H)] if s.lod < 1 else [(top, H - .7), (top * .6, H - .12), (0, H)], (48, 18, 10, 8)[s.lod + 1]), paint, 3, f'head{key}', .5, 60)
    drum(s, r + .02, r + .02, .45, 1.9, iron(), 'skirt', res=.55, lods=3)
    return r, top, paint


def plinth(s, r):
    s.put(lathe([(min(1.7, r * 1.24), 0), (min(1.7, r * 1.24), .42), (0, .42)], 8, start=PI / 8), concrete(dusty=.6), 3, 'plinth', .7)


def whole(s, v):
    bare = iron()
    r, top, paint = shell(s, v)
    plinth(s, r)
    s.put(lathe([(r + .16, .42), (r + .16, .47), (r, .50)], s.seg(18, 6)), bare, 1, 'foot')
    s.detail(total([box(r + .09, 0, .58, .13, .02, .22).at(R('Z', i * 22.5)) for i in range(16)]), bare)
    s.detail(studs([((r + .12) * math.cos(a), (r + .12) * math.sin(a), .47) for a in np.linspace(.2, TAU + .2, 17)[:-1]], (0, 0, 1), .035, .06, hexed=True), bare)
    s.detail(plate([(-.34, 0, 0), (.34, 0, 0), (.34, 0, .8), (0, 0, 1.0), (-.34, 0, .8)], .02).at(T(0, -r - .018, .55)), burnt(1, 0))
    spans = []
    for i, (f, a0, a1) in enumerate(DECKS):
        z, q = f * H, r if v or f < .62 else top
        platform(s, q + .02, q + 1.0, z, a0, a1, bare, n=12 if a1 - a0 < 359 else 14)
        spans.append((z, q, a0, a1))
    low = 0
    for i, (z, q, a0, a1) in enumerate(spans):
        a = math.radians(a0 + 14 if i < 3 else 200)
        rr = max(q, r if low < NECK - 1 else q) + (.34 if i else .42)
        d = Vector((math.cos(a), math.sin(a), 0))
        s.ladder(d * rr + Vector((0, 0, low)), d * rr + Vector((0, 0, z + 1.1)), bare, out=d, cage=True, step=.33)
        low = z
    p = r + .34
    s.rod([(0, 0, H - .1), (0, 0, H + .4), (.16, 0, H + .62), (p - .2, 0, H + .62), (p, 0, H + .4), (p, 0, 1.4), (p + .16, 0, 1.15), (p + .7, 0, 1.15)], .2, grey(), 9, 3, '@lineG', 9 if s.lod < 2 else 1, caps=(False, False), low=4)
    for z in (5, 10, 15, 20, 24):
        s.put(beam(rect(.05, .10), (r - .3, 0, z), (p + .16, 0, z), caps=(False, False)), bare, 1, 'clip')
    joint(s, (p + .72, 0, 1.15), (1, 0, 0), .2, 12)
    for i, (f, g, c) in enumerate(((.2, 118, 'I'), (.47, 215, 'G'), (.71, 300, 'I'))):
        q = r if v or f < .6 else top
        m = R('Z', g + v * 25)
        path = [(q - .05, 0, f * H), (r + .45, 0, f * H), (r + .6, 0, f * H - .18), (r + .6, 0, .3)]
        line(s, [tuple(m @ Vector(x)) for x in path], .11, c, 7, 2, None, caps=(False, False), low=3)
        joint(s, m @ Vector((q + .16, 0, f * H)), m.to_3x3() @ Vector((1, 0, 0)), .12, 9, False, 1)
    for f, g in ((.31, 60), (.57, 200), (.81, 330)):
        q = r if v or f < .62 else top
        e = R('Z', g) @ facing((q + .10, 0, f * H + .75), (1, 0, 0))
        s.put(lathe([(.30, -.14), (.30, 0), (.38, 0), (.38, .09), (0, .13)] if s.lod < 1 else [(.36, -.14), (.36, .09), (0, .11)], s.seg(12, 5)).at(e), red(), 2, 'manway')
        s.detail(studs([(math.cos(a) * .34, math.sin(a) * .34, .09) for a in np.linspace(0, TAU, 13)[:-1]], (0, 0, 1), .02, .03, hexed=True).at(e), bare)
    s.put(tube([(-.3, 0, H - .1), (-.3, 0, H + 1.5)], .02, 8 if s.lod < 0 else 3, caps=(False, False)), bare, 2, 'rod')
    panel(s, LOOKS[v][2], '', (0, 0, 5.2), 1.5, 0xd2cab2 if v != 1 else 0xb5b3a8, 0x23211e, f'name{v}', .36, -90, r, 'Z', 1)


def fallen(s, v):
    """Torn off above its foot, folded in the middle, flattened where it hit."""
    r, top, _ = LOOKS[v]
    bare = iron()
    plinth(s, r)
    s.warp = crumple(.10, .7, 3)
    s.put(sheet(lambda u, w: np.c_[(r + .06 * w) * np.cos(TAU * u), (r + .06 * w) * np.sin(TAU * u), .42 + w * (.55 + .45 * np.sin(u * 19) * np.sin(u * 47 + 1))], (18, 18, 10, 6)[s.lod + 1], (2, 2, 1, 1)[s.lod + 1], thick=.02, closed=True, rim=False), bare, 3, 'stump', .6, 30)
    s.warp = None
    s.frame = T(1.2, .1, r * .86) @ R('Z', 3) @ R('Y', 90)

    def hit(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        fold_ = np.exp(-((x - 13.5) / 1.6) ** 2) * .62 + .16
        z = z * (1 - fold_)
        y = y * (1 + fold_ * .45) + .035 * np.maximum(x - 13.5, 0) ** 1.5
        q = np.c_[x, y, np.maximum(z, -.05)]
        return crease(.07, 1.3, 4 + v)(q)
    s.warp = hit
    shell(s, v, (2, 2, 2, 1)[s.lod + 1])
    s.put(lathe([(0, 1.3), (r - .14, 1.3), (r, .46)], (56, 18, 10, 8)[s.lod + 1]), burnt(1, .1), 3, 'throat', .4)
    s.frame = Matrix()
    s.warp = chain(crumple(.16, 1.3, 8), ground_out(-.02))
    for i, (f, a0, a1) in enumerate(DECKS):
        x = 1.2 + f * H
        m = T(x, (.035 * max(0, x - 13.5) ** 1.5), r * .8) @ R('Y', 80 + 6 * i)
        s.frame = m
        platform(s, top + .1, top + 1.05, 0, 100 if i % 2 else -70, 250 if i % 2 else 80, bare, n=7, bracket=False, lods=3 if i < 3 else 2)
    s.frame = Matrix()
    s.ladder((2.5, -r - .7, .10), (9, -r - 1.0, .16), bare, out=(0, 0, 1), cage=False)
    s.ladder((14, r + 1.6, .10), (20, r + 2.4, .16), bare, out=(0, 0, 1), cage=False)
    line(s, [(1.6, r + .5, .2), (8, r + .75, .2), (13, r + 1.2, .22), (18, r + .4, 1.3), (25, r + 1.6, .2)], .2, 'G', 8, 3, 8, low=3, caps=(s.lod < 2, s.lod < 2))
    s.warp = None


def build(s):
    s.kind('column', end=6000, mid=55, far=260, topple=True, res=.75)
    for v in range(2):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in range(2):
        s.make(f'v{v}x', lambda q, v=v: fallen(q, v))
