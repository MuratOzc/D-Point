import numpy as np
from yard import *  # noqa: F403

HX, UP = 8.0, 5.8


def h(x):
    return .7 + (x + HX) / (2 * HX) * (UP - 1.2)


def iron_():
    return coat(0x6f5a48, rust=.75, wear=.5, streak=.6, dusty=.35)


def band():
    return plain((.030, .029, .029, 1), .85, dusty=.6, dust=(.45, .42, .36, 1))


def stones():
    return plain((.34, .32, .28, 1), .95, spread=.5, scale=8, bump=1.0, dusty=.3, dust=(.45, .42, .36, 1))


def belt(s, dead=False):
    m, sub = iron_(), (1 if not dead else 8)
    n = {-1: 16, 0: 16, 1: 8, 2: 4}[s.lod]
    for d in (1, -1):
        y = -d * .5
        for low, w in ((0, .12), (-.5, .10)):
            s.put(beam(rect(.06, w), (-HX, y, h(-HX) + low), (HX, y, h(HX) + low), (0, 0, 1), 4 if s.lod < 2 else 1, max(1, sub // 4) if s.lod < 2 else max(1, sub // 2), (s.lod < 1, s.lod < 1)), m, 3, 'chord', .8)
        for i in range(n):
            a, b, u = -HX + i * 16 / n, -HX + (i + 1) * 16 / n, i % 2
            s.strut((a, y, h(a) - (0 if u else .5)), (b, y, h(b) - (.5 if u else 0)), .055, m, 'lace', .008, (0, -d, 0), 3, thin=True)
            if s.lod < 1:
                s.strut((a, y, h(a)), (a, y, h(a) - .5), .05, m, 'lace', .008, (0, -d, 0), 1)
    if s.lod < 1:
        for i in range(8):
            x = -HX + 1 + 2 * i
            s.strut((x, -.5, h(x) - .5), (x, .5, h(x) - .5), .05, m, 'lace', .008, (0, 0, -1), 1)
    for i in range(11):
        x = -HX + .9 + i * 1.42
        s.put(tube([(x, -.46, h(x) + .02), (x, .46, h(x) + .02)], .055, s.seg(6, 3), caps=(False, False)), iron(), 1, 'idler')
    for x, lod in ((-HX * .35, 3), (HX * .45, 3), (HX * .9, 3)):
        top = h(x) - .5
        for d in (1, -1):
            s.put(beam(rect(.10, .10), (x + .4, d * .74, 0), (x, d * .47, top), (0, 1, 0), 1, 1 if not dead else 3, caps=(False, False)), m, lod, 'leg')
            s.put(box(x + .4, d * .74, .03, .30, .26, .06, skip='z'), m, 1, 'shoe')
        for f, g in ((.12, .5), (.5, .9)):
            a = lambda t, d: (x + .4 - .4 * t, d * (.74 - .27 * t), top * t)
            s.strut(a(f, 1), a(g, -1), .06, m, 'lace', .008, (1, 0, 0), 2)
            s.strut(a(f, -1), a(g, 1), .06, m, 'lace', .008, (1, 0, 0), 2)
    if dead:
        hang = lambda u: .0 - .55 * np.sin(PI * u) * (np.sin(u * 9) > -.2)
        s.put(sheet(lambda u, w: np.c_[-HX + 10.5 * u, (w - .5) * .74, h(-HX + 10.5 * u) + .10 + hang(u)], (12, 12, 6, 3)[s.lod + 1], 1, thick=.03, rim=False, tile=(3 if s.lod < 2 else 1, 1)), band(), 3, 'belt', .7)
    else:
        k_ = 3 if s.lod < 2 else 1
        trough = lambda u, w: np.c_[-HX + 2 * HX * u, (w - .5) * .78, h(-HX + 2 * HX * u) + .08 + .07 * np.abs(2 * w - 1) ** 1.5]
        s.put(sheet(trough, k_, (6, 2, 2, 1)[s.lod + 1], (2 * HX, .80), .02, tile=(k_, 1), rim=False), band(), 3, 'belt', .7)
        s.put(sheet(lambda u, w: np.c_[-HX + 2 * HX * u, (.5 - w) * .72, h(-HX + 2 * HX * u) - .10], k_, 1, (2 * HX, .72), .02, tile=(k_, 1), rim=False), band(), 3, 'belt', .7)
        nu = (90, 26, 10, 3)[s.lod + 1]

        def load(u, w):
            x = -HX + .5 + (2 * HX - .8) * u
            a = 1 - 2 * w
            up = .16 * (1 - a * a) * (1 + .35 * np.sin(x * 2.9) + .25 * np.sin(x * 7.3 + a) + .5 * (s.lod < 0) * np.sin(x * 41) * np.sin(w * 23 + x * 9))
            return np.c_[x, -a * .30, h(x) + .10 + up]
        s.put(sheet(load, nu, 2 if s.lod >= 0 else 8, (2 * HX, .62), tile=(2 if s.lod < 2 else 1, 1)), stones(), 3, 'load', .8, 60)
    lean = Matrix() if not dead else T(-HX, 0, 0) @ R('Y', -9) @ T(HX, 0, 0)
    x0 = -HX + .25
    for turn, off in ((0, .64), (180, .64), (90, .60), (-90, .60)):
        w0, w1 = (.62, .46) if turn % 180 == 0 else (.64, .40)
        g = lambda k_, o0, o1: Geo([(-w1, -o1, .95), (w1, -o1, .95), (w0, -o0, 1.62), (-w0, -o0, 1.62)], [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], [0], [(2 * w0, .75)])
        p = g(0, off, off - .22)
        s.put(p.at(lean, T(x0, 0, 0), R('Z', turn)), m, 3, 'hopper', 1.0)
        s.put(p.back().at(lean, T(x0, 0, 0), R('Z', turn), S(.97, .97, 1)), m, 3, 'hopper', 1.0)
    for x in (x0 - .5, x0 + .5):
        for d in (1, -1):
            s.put(beam(rect(.08, .08), (x, d * .52, 0), (x, d * .52, 1.15), (0, 1, 0), caps=(False, False)).at(lean), m, 2, 'hleg')
    s.put(tube([(HX, -.44, h(HX) + .0), (HX, .44, h(HX) + .0)], .17, s.seg(10, 5)), iron(), 2, 'drum')
    s.put(tube([(-HX, -.44, h(-HX) + .0), (-HX, .44, h(-HX) + .0)], .15, s.seg(8, 5)), iron(), 1, 'drum')
    y = coat(0x5a6d5c, rust=.4, oil=.3)
    s.put(box(HX - .75, -.82, h(HX - .75) - .12, .62, .44, .40), y, 2, 'gearbox')
    s.put(tube([(HX - 1.45, -.82, h(HX - .75) - .08), (HX - 1.05, -.82, h(HX - .75) - .08)], .19, s.seg(9, 4)), y, 2, 'motor')
    s.put(box(HX - .1, 0, h(HX) - .34, .5, .86, .06), m, 1, 'lipplate')
    s.put(plate([(HX - 1.0, -.62, h(HX) - .30), (HX + .12, -.62, h(HX) + .02), (HX + .12, -.62, h(HX) + .26), (HX - .95, -.62, h(HX) - .02)], .05), coat(0xb98a30, rust=.4), 2, 'guard')
    walk = lambda u, w: np.c_[-HX + 1.2 + (2 * HX - 2.6) * u, .55 + w * .42, h(-HX + 1.2 + (2 * HX - 2.6) * u) - .30]
    s.put(sheet(walk, 2 if not dead else 6, 1, thick=.05, rim=s.lod < 1, tile=(2, 1) if not dead else (1, 1)), wood((.34, .27, .19, 1), boards=.2, dusty=.4, dust=DUST), 2, 'walk' + ('x' if dead else ''), .6)
    pts = [(x, .97, h(x) - .28) for x in ((-HX + 1.2, HX - 1.4) if not dead else np.linspace(-HX + 1.2, HX - 1.4, 5))]
    s.rail(pts, m, .95, gap=2.6, kick=False, lods=2)


def fallen(s):
    def down(v):
        q = v.copy()
        f = np.interp(v[:, 0], [-8, -4.5, -.5, 2.2, 5, 8.2], [1, .62, .10, .16, .36, .30])
        q[:, 2] = v[:, 2] * f + .06 * (v[:, 2] > .3)
        q[:, 1] = v[:, 1] * (1 + .5 * (1 - f) * (v[:, 2] < 1.5)) - .75 * np.sin((v[:, 0] + 8) * .2) * np.minimum(1, v[:, 2] / 3)
        q[:, 0] = v[:, 0] + .35 * np.sin(v[:, 0] * .5) * (1 - f)
        return q
    s.warp = chain(down, crumple(.10, 1.1, 5), ground_out(-.02))
    belt(s, True)
    s.warp = None


def build(s):
    s.kind('conveyor', end=1600, mid=35, far=150)
    s.make('v0', belt)
    s.make('v0x', fallen)
