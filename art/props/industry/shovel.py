import math

import numpy as np
from yard import *  # noqa: F403

OCHRE, TIP = 0xa87f34, (4.45, 0, 4.35)


def yellow():
    return coat(OCHRE, rust=.42, wear=.42, streak=.8, dusty=.35, oil=.1)


def track(s, d, m=Matrix(), dead=False):
    """One crawler; pads and rollers are in the picture, the outline is the model."""
    k_ = (9, 4, 2, 2)[s.lod + 1]
    end = lambda c, r, z, a, b: [(c + r * math.cos(q), z + r * math.sin(q)) for q in np.linspace(a, b, k_ + 1)]
    out = end(1.50, .46, .47, -PI / 2, PI / 2) + end(-1.50, .46, .47, PI / 2, PI * 1.5)
    if s.lod < 1:
        out = out[:k_ + 1] + [(.75, .87), (0, .85), (-.75, .87)] + out[k_ + 1:]
    w, y = .56, 1.53
    pts = [(x, d * y, z) for x, z in out]
    g = plate(pts if d < 0 else pts[::-1], w)
    if s.lod < 0:
        ring = lambda q, y_: [(x * q, y_, .47 + (z - .47) * (q + .02 * (q < 1))) for x, z in out]
        g = plate(pts if d < 0 else pts[::-1], w, two=True)
        inner = [(x * .93, d * (y - .10), .47 + (z - .47) * .80) for x, z in out]
        keep = [i for i in range(len(g.f)) if g.isl[i] == 1]
        g = Geo(g.v, [g.f[i] for i in keep], [g.uv[i] for i in keep], [1] * len(keep), g.size)
        s.detail(plate(inner if d < 0 else inner[::-1], .1).at(m), dark())
        lip = np.array(pts), np.array([(x * .94, d * y, .47 + (z - .47) * .82) for x, z in out])
        n = len(pts)
        f = [((i, (i + 1) % n, n + (i + 1) % n, n + i) if d < 0 else (n + i, n + (i + 1) % n, (i + 1) % n, i)) for i in range(n)]
        s.detail(Geo(np.vstack(lip), f, [[(0, 0)] * 4] * n, [0] * n, [(1, 1)]).at(m), iron())
        for x, z, r in ((1.50, .47, .34), (-1.50, .47, .34), (-.9, .30, .20), (-.45, .30, .20), (0, .30, .20), (.45, .30, .20), (.9, .30, .20), (-.5, .72, .10), (.5, .72, .10)):
            s.detail(lathe([(r, -.12), (r, -.02), (r * .8, -.02), (r * .75, -.06), (r * .3, -.06), (r * .28, 0), (0, 0)], 28).at(m, facing((x, d * (y - .02), z), (0, d, 0))), iron())
        per = [Vector((x, 0, z)) for x, z in out] + [Vector((out[0][0], 0, out[0][1]))]
        total_ = sum((b - a).length for a, b in zip(per, per[1:]))
        for i in range(34):
            q = (i + .5) * total_ / 34
            for a, b in zip(per, per[1:]):
                if q <= (b - a).length:
                    p, t = a.lerp(b, q / (b - a).length), (b - a).normalized()
                    s.detail(box(0, 0, 0, .05, w * .98, .05).at(m, T(p.x, d * (y - w / 2), p.z), basis((0, 0, 0), t, (t.z, 0, -t.x))), iron())
                    break
                q -= (b - a).length
    s.put(g.at(m), iron(), 3, 'track', .9, 50)


def bucket(s, m, mat):
    s.put(box(0, 0, 0, 1.0, 1.05, .92, skip='Z').at(m), mat, 3, 'bucket', 1.2)
    s.put(box(0, 0, .02, .92, .97, .86, skip='Z').back().at(m), mat, 3, 'bucketin', .8)
    s.put(total([strip([(0, 0), (.04, 0)], [0, 1], l).at(T(x, y, .46), R('Z', r), T(-l / 2, 0, 0)) for x, y, r, l in ((0, -.525, 0, 1.0), (0, .525, 180, 1.0), (.5, 0, 90, 1.05), (-.5, 0, -90, 1.05))]).merged().at(m), mat, 1, 'lip')
    for y in (-.40, -.13, .13, .40):
        s.put(beam(rect(.11, .10), (.46, y, .40), (.80, y, .56), (0, 0, 1)).at(m), coat(0x6b6a66, rust=.4, wear=.6, metal=.5), 2 if abs(y) > .2 else 1, 'tooth')
    s.put(tube([(0, -.55, .30), (0, -.60, .75), (0, .60, .75), (0, .55, .30)], .035, s.seg(5, 3)).at(m), iron(), 1, 'bail')


def digger(s, dead=False):
    tag = 'x' if dead else ''
    s.row['res'] = .7 if dead else 1.0
    y = charred(OCHRE) if dead else yellow()
    iron_ = iron()
    track(s, -1)
    track(s, 1) if not dead else track(s, 1, T(.35, .55, -.06) @ R('Z', -9) @ R('X', 11), True)
    s.put(box(0, 0, .74, 2.5, 1.96, .42), iron_, 3, 'car', .8)
    s.put(lathe([(.95, 0), (.95, .14)], s.seg(16, 6)).at(T(-.3, 0, .94)), iron_, 2, 'ring')
    m = T(-.3, 0, 1.05) @ R('Z', 20) if not dead else T(-.45, -.10, .98) @ R('Z', 26) @ R('X', -5) @ R('Y', -4)
    s.frame = m
    s.put(box(-.5, 0, .14, 4.0, 2.7, .26), iron_, 3, 'plate', .8)
    if dead:
        s.warp = chain(crease(.06, .9, 4), crumple(.10, 1.2, 7))
    q = cabin(s, T(-.92, 0, .27), 3.0, 2.6, 2.08 if not dead else 1.75, [y] * 4, ['hs' + tag, 'hs' + tag, 'hf' + tag, 'hb' + tag])
    for i in range(7):
        s.detail(box(.42 + i * .16, -.02, 1.25, .09, .06, .85).at(q[0]), dark())
        s.detail(box(.42 + i * .16, -.045, 1.25, .035, .05, .87).at(q[0], T(-.05, 0, 0)), y)
    s.detail(box(2.35, -.01, 1.02, .82, .04, 1.72).at(q[0]), y)
    s.detail(box(2.66, -.05, 1.0, .04, .05, .18).at(q[0]), iron_)
    s.detail(total([box(x, -.004, 1.04, .07, .02, 2.04).at(q[0]) for x in (.04, 1.72, 2.96)] + [box(x, -.004, 1.04, .07, .02, 2.04).at(q[3]) for x in (.04, 1.3, 2.56)]), y)
    s.detail(studs([(x, 0, z) for x in np.linspace(.1, 2.9, 24) for z in (.05, 2.02)], (0, -1, 0), .012, .010).at(q[0]), y)
    s.detail(total([box(.65 + i * 1.3, -.02, 1.2, .8, .05, .06).at(q[3], T(0, 0, z)) for i in (0, 1) for z in (-.4, -.2, 0, .2, .4)]), dark())
    top = 2.36 if not dead else 2.02
    s.put(sheet(lambda u, w: np.c_[-2.52 + 3.2 * u, (w - .5) * 2.8, top + .16 * np.sin(PI * w)], 1 if not dead else 3, (12, 4, 2, 2)[s.lod + 1], thick=.05), iron_ if not dead else y, 3, 'roof' + tag, .7, 50)
    if not dead:
        c = cabin(s, T(1.18, -.78, .27), 1.2, 1.04, 1.78, [y] * 4, ['cs', 'cs', 'cf', 'cb'], res=1.1)
        for a, w in ((0, .84), (1, .84), (2, .80)):
            windows(s, c[a], ((.6 if a < 2 else .52, 1.24),), w, .74, y, bars=1)
        s.put(box(1.2, -.78, 2.10, 1.38, 1.2, .08), iron_, 3, 'croof', .7)
    else:
        for x in (.70, 1.72):
            s.put(beam(rect(.07, .07), (x, -1.26, .27), (x + .25, -1.15, 1.55), (0, 1, 0)), y, 2, 'cpost')
        s.put(box(1.35, -.95, .75, 1.1, .7, .9), y, 3, 'cx', .7)
    s.put(box(-2.62, 0, .85, .42, 2.5, 1.1), coat(0x6a5a3a, rust=.45) if not dead else iron_, 3, 'weight' + tag, .7)
    s.warp = None
    s.rod([(-1.9, .7, top + .1), (-1.9, .7, top + .75), (-2.05, .7, top + .85)] if s.lod < 1 else [(-1.9, .7, top + .1), (-1.95, .7, top + .85)], .08, iron_, 7, 2, '@flue')
    tip = Vector(TIP) if not dead else Vector((5.2, .9, .10))
    foot = Vector((1.05, 0, .42))
    for d in (1, -1):
        a, b = foot + Vector((0, d * .45, 0)), tip + Vector((0, d * .17, 0))
        if dead:
            mid = a.lerp(b, .42) + Vector((0, .15, .85))
            s.put(tube([a, mid, b], .12, 4 if s.lod < 2 else 3, 1, up=(0, 1, 1)), y, 3, 'boomx', 1, 30)
        else:
            s.put(beam(chan(.10, .30, .02, s.lod + (s.lod == 0)), a, b, (0, 0, 1), caps=(s.lod < 1, s.lod < 1)), y, 3, 'boom', 1.1)
    if not dead:
        for i in range(6):
            f = lambda t, d: tuple((foot + Vector((0, d * .45, 0))).lerp(tip + Vector((0, d * .17, 0)), t))
            s.strut(f(.12 + i * .13, 1 if i % 2 else -1), f(.25 + i * .13, -1 if i % 2 else 1), .10, y, 'lace', .012, (-.7, 0, .7), 2)
    s.put(lathe([(.16, -.22), (.32, -.22), (.32, -.14), (.25, -.10), (.25, .10), (.32, .14), (.32, .22), (.16, .22)] if s.lod < 1 else [(.05, -.22), (.32, -.2), (.32, .2), (.05, .22)], s.seg(14, 6)).at(T(*tip), R('X', 90)), iron_, 3 if not dead else 2, 'sheave')
    if dead:
        s.frame = m @ T(2.7, -1.75, -.72) @ R('Z', -38) @ R('Y', 82)
        s.put(box(-1.1, .0, .10, .26, .22, 2.9), iron_, 3, 'stick')
        s.frame = Matrix()
        bucket(s, T(3.6, -2.35, .42) @ R('Z', -30) @ R('X', 68), iron_)
        hole(s, (-1.2, -1.50, 2.0), (-.42, -.9, 0), .30, 20)
        hole(s, (-2.0, -1.10, 2.4), (-.42, -.9, 0), .16, 70)
        for i in range(8 if s.lod < 1 else 0):
            s.put(box(0, 0, 0, .21, .54, .05).at(T(-1.9 - .23 * i, 1.3 + .02 * i, .05 + .03 * (i % 2)), R('Z', 8 - 3 * i), R('Y', 10 * (rnd(i) - .5))), iron_, 1, 'pad')
        return
    apex = Vector((-.55, 0, 3.35))
    for d in (1, -1):
        s.put(beam(rect(.10, .10), (.35, d * .55, 2.35), apex + Vector((0, d * .12, 0)), (0, 1, 0)), iron_, 2, 'gantry')
        s.put(beam(rect(.08, .08), (-1.9, d * .55, 2.35), apex + Vector((0, d * .12, 0)), (0, 1, 0)), iron_, 2, 'gantry')
        s.rod([apex + Vector((0, d * .14, 0)), tip + Vector((0, d * .12, .30))], .02 if s.lod < 1 else .03, dark(), 3, 2 if d > 0 else 1, '@stay', caps=(False, False), low=3)
        s.rod([tip + Vector((.30, d * .10, 0)), (4.98, d * .12, 1.36)], .02 if s.lod < 1 else .03, dark(), 3, 2 if d > 0 else 1, '@stay', caps=(False, False), low=3)
    mid = foot.lerp(tip, .44)
    s.put(box(mid.x, 0, mid.z + .05, .52, .66, .46), iron_, 2, 'saddle')
    s.put(beam(rect(.22, .28), (1.45, 0, 2.72), (4.85, 0, 1.02)), iron_, 3, 'stick')
    bucket(s, T(5.0, 0, .62), iron_)
    s.put(box(.1, 1.52, -.02, 1.8, .34, .06), grating(), 1, 'walk', .5)
    s.ladder((1.3, -1.37, -.75), (1.3, -1.37, .28), iron_, out=(0, -1, 0), lods=1, wide=.4)
    s.frame = Matrix()


def build(s):
    s.kind('shovel', end=2200, mid=42, far=170)
    s.make('v0', lambda q: digger(q))
    s.make('v0x', lambda q: digger(q, True))
