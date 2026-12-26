import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hull import *  # noqa: E402,F403

SIZES = [[54, 5, 8], [49, 4.4, 7.2], [46, 4.6, 7.4], [8, 5.2, 6.6], [7, 5, 6], [7, 5, 6]]
NU = (36, 36, 18, 9)
WHITE, BUFF = 0xe4e0d2, 0xc7a55a


def white(rust=.36):
    return steel(hexa(WHITE), rust=rust, wear=.26, streak=1.0, dusty=.05, dust=SALT, foot=0)


def buff():
    return steel(hexa(BUFF), rust=.36, wear=.34, streak=.8, dusty=.05, dust=SALT, foot=0)


def dark(c=0x3c4243):
    return steel(hexa(c), rust=.45, wear=.45, streak=.7, dusty=.1, dust=SALT, foot=0)


def planks():
    return wood((.34, .28, .20, 1), boards=.18, dusty=.15, dust=SALT)


def hatch(s, x, y, l, w, share, wreck=False):
    k_ = (12, 3, 1, 1)[s.lod + 1]
    for turn, long, off in ((0, l, w / 2), (180, l, w / 2), (90, w, l / 2), (-90, w, l / 2)):
        s.put(strip([(0, -.1), (0, 1.0)], [0, 1], long, max(1, round(long / 4.8)) if s.lod < 2 else 1).at(T(x, 0, y), R('Z', turn), T(-long / 2, -off, 0)), dark(0x7d7a70), 3, 'coam', .7)
    if s.lod < 1:
        for d in (-1, 1):
            s.put(total([box(x - l / 2 + (i + .5) * l / 5, d * (w / 2 + .08), y + .45, .10, .16, .85, skip='zy' if d > 0 else 'zY') for i in range(5)]).merged(), dark(0x7d7a70), 1, 'stay', .6)

    def cover(u, q):
        sag = -.5 * np.sin(PI * u) * np.sin(PI * q) if wreck else 0
        return np.c_[x + (u - .5) * (l + .12), (q - .5) * (w + .12), y + 1.0 + .24 * np.sin(PI * q) + .03 * np.sin(u * 24) + sag]
    top = sheet(cover, k_, (12, 4, 2, 2)[s.lod + 1])
    q = np.linspace(0, 1, (12, 4, 2, 2)[s.lod + 1] + 1)
    for e in (-1, 1):
        pts = [(x + e * (l / 2 + .02), (a - .5) * (w + .12), y + 1.0 + .24 * math.sin(PI * a)) for a in q]
        s.put(plate(pts[::-e], .01, sides=False, two=False), plain((.17, .17, .12, 1), .92, spread=.35, scale=5, bump=.6, dusty=.3, dust=SALT), 3 if wreck else 2, 'gable', .6)
    s.put(top, plain((.17, .17, .12, 1) if not wreck else (.12, .075, .05, 1), .92, spread=.35, scale=5, bump=.6, dusty=.3, dust=SALT), 3, share, .5, 50)


def gear(s, x, y, high, reach):
    """King post with four booms, winches at its foot."""
    m = buff()
    s.put(tube([(x, 0, y), (x, 0, y + high * .6), (x, 0, y + high)], [.36, .30, .16], (18, 9, 6, 4)[s.lod + 1], 3 if s.lod < 2 else 1, caps=(False, s.lod < 2)), m, 3, 'post')
    s.put(box(x, 0, y + high * .72, .5, 4.6, .3), m, 3, 'tree')
    s.put(box(x, 0, y + 1.6, .7, 3.6, .28), m, 1, 'tree')
    for d in (1, -1):
        for e in (1, -1):
            tip = (x + e * reach, -d * (1.2 + .5 * e), y + high * .52 + d * e * .8)
            s.put(tube([(x + e * .4, -d * 1.5, y + 1.6), tip], [.17, .10], (12, 6, 4, 3)[s.lod + 1], 2 if s.lod < 2 else 1, caps=(s.lod < 2, s.lod < 1)), m, 3, 'boom')
            rope_ = plain((.03, .03, .03, 1), .8)
            for a, b in (((x, 0, y + high * .95), tip), (tip, (tip[0], tip[1], y + 2.4))):
                s.put(tube([a, b], .025 if s.lod < 1 else .035, 3, caps=(False, False)), rope_, 2, 'fall')
            s.put(box(tip[0], tip[1], y + 2.3, .16, .16, .34), dark(), 1, 'hook')
        w = -d * 2.0
        s.put(box(x + 1.1, w, y + .22, 1.3, 1.6, .44, skip='z'), dark(0x59605a), 2, 'winch', .8)
        s.put(tube([(x + 1.1, w - .95, y + .72), (x + 1.1, w + .95, y + .72)], .32, s.seg(9, 5)), dark(), 2, 'drum', .8)
        for q in (-.42, .42):
            s.put(plate([(x + .7, w + q, y + .4), (x + 1.5, w + q, y + .4), (x + 1.35, w + q, y + 1.1), (x + .85, w + q, y + 1.1)], .07), dark(0x59605a), 1, 'cheek')
    s.ladder((x + .40, 0, y), (x + .24, 0, y + high * .95), m, out=(1, 0, 0), step=.45, wide=.36)
    s.put(tube([(x, 0, y + high), (x, 0, y + high + 1.2)], .05, s.seg(5, 3)), m, 1, 'tip')


def ropes(s, pts, quay, side):
    """Mooring lines down to the quay, which lies on game +Z."""
    n = (12, 6, 4)[min(2, s.lod + 1)]
    for x, y, dx in pts:
        a, b = (x, -(side - 2.7), y), (x + dx, -(side + 1.6), quay + .4)
        s.put(tube([(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) - .9 * math.sin(PI * t)) for t in np.linspace(0, 1, n + 1)], .05, 8 if s.lod < 0 else 3, 2, caps=(False, False)), rope(), 2, 'line', .6)


def freighter(s, v):
    L, hy, B = SIZES[v]
    h = Hull(L, B, hy * 2, 5 if v == 0 else 4, 1.7 if v == 0 else 1.4)
    water = .36 if v == 0 else .39
    paint = steel(hexa(0x33383b if v == 0 else 0x3f6272), rust=.40, wear=.36, streak=1.0, dusty=.06, dust=SALT, foot=0, bev=.03)
    red_ = steel(hexa(0x7d2f25), rust=.45, wear=.4, streak=.6, dusty=0, foot=0, wet=h.D * water - .5)
    pale, inner = steel(hexa(0xd9d2c0), rust=.4, wear=.4, streak=.9, dusty=.05, dust=SALT, foot=0), white(.42)
    tag = str(v)
    bands = [(0, water, (8, 3, 2, 1), red_, 'keel', .12), (water, water + .035, (1, 1, 1, 1), pale, 'strip', .6), (water + .035, .93, (10, 4, 3, 2), paint, 'body' + tag, .8), (.93, 1, (2, 1, 1, 1), pale if v == 0 else inner, 'top', .7)]
    shell(s, h, bands if s.lod < 2 else bands[:1] + [(water, .93, (1, 1, 1, 2), paint, 'body' + tag, .8)] + bands[3:], NU, 6 if s.lod < 2 else 3)
    transom(s, h, bands if s.lod < 2 else bands[:1] + [(water, 1, (1, 1, 1, 1), paint, 'body' + tag, .8)])
    decking(s, h, 1.05, NU, 6 if s.lod < 2 else 3, planks(), inner, '', res=(.36, .6), cap=.30, far=True)
    y = h.D - 1.05
    if v == 0:
        for x in (-40, -23, 14, 30):
            hatch(s, x, y, 9.5, 7.6, 'tarp')
        for x, high in ((-31.5, 15), (22, 16), (38, 13)):
            gear(s, x, y, high, 8.5)
        ropes(s, ((46, h.D + 1, 6), (42, h.D + .6, -9), (-49, h.D, -5), (-45, h.D, 9)), 6.4, 9.0)
        cargo = ((-46, -2), (-14.5, -5), (7, 5), (24, -4))
    else:
        for x in (-12, 14):
            hatch(s, x, y, 19, 8.4, 'tarp')
        gear(s, 1, y, 13, 9)
        gear(s, 30, y, 10, 6)
        ropes(s, ((42, h.D + .9, 7), (37, h.D + .5, -9), (-45, h.D, -4), (-41, h.D, 9)), 6.2, 8.8)
        cargo = ((-25, 4), (25.5, -3))
    for i, (x, w) in enumerate(cargo):
        s.put(box(0, 0, .6, 2, 1.4, 1.2, skip='z').at(T(x, w, y), R('Z', 9 * i)), wood((.42, .31, .19, 1), boards=.2), 2, 'case')
    for d in (1, -1):
        p = h.at(.955, .8)
        m = T(p.x, d * (p.y - .05), p.z) @ R('Z', d * 34)
        s.put(lathe([(.28, 0), (.46, .05), (.46, -.12)][::-1] if s.lod > 0 else [(.46, -.12), (.46, .05), (.26, .07), (.22, -.1), (0, -.1)], s.seg(9, 5)).at(m, facing((0, 0, 0), (0, -d, 0))), dark(), 2, 'hawse', lone=True)
        s.put(box(0, -d * .10, -.75, .22, .2, 1.3).at(m), dark(), 2, 'shank', lone=True)
        s.put(total([box(q * .55, -d * .14, -1.35 + .12, .75, .28, .3).at(R('Y', q * 24)) for q in (-1, 1)]).merged().at(m), dark(), 2, 'fluke', lone=True)
    s.put(tube([(L - 5.4, -1.3, y + .75), (L - 5.4, 1.3, y + .75)], .42, s.seg(9, 5)), dark(), 2, 'drum')
    s.put(box(L - 5.4, 0, y + .28, 1.6, 2.2, .56, skip='z'), dark(0x59605a), 2, 'winch')
    for x in (L - 9, -L + 6, -L + 12):
        for d in (1, -1):
            t = (x + L) / (2 * L)
            yy = -float(h.skin([t], [1])[0][1]) - .9
            for q in (-.35, .35):
                s.put(lathe([(.16, 0), (.16, .55), (.22, .6), (0, .66)] if s.lod < 1 else [(.18, 0), (.2, .6), (0, .62)], s.seg(7, 4)).at(T(x + q, d * yy, float(h.rail(t)) - 1.05)), dark(), 2 if d > 0 else 1, 'bitt')
    s.put(tube([(L - 1.6, 0, h.rail(1.0) - .6), (L - 1.6, 0, h.D + 4.6)], .07, s.seg(6, 3)), white(), 2, 'pole')
    s.put(tube([(-L + 1.2, 0, h.D), (-L + .4, 0, h.D + 3.6)], .05, s.seg(6, 3)), white(), 2, 'pole')
    if s.lod < 1:
        for i in range(26):
            if i % 5 == 4:
                continue
            for d in (1, -1):
                p = h.at(.08 + i * .03, .72)
                g = lathe([(.27, -.03), (.27, .035), (.18, .035)], 16 if s.lod < 0 else 9)
                s.put(g.at(facing((p.x, d * p.y, p.z), (0, -d, -.06))), pale, 1, 'ring', 1.0, lone=True)
                s.put(lathe([(.19, 0), (0, 0)], 16 if s.lod < 0 else 9).at(facing((p.x, d * (p.y - .012), p.z), (0, -d, -.06))), pane(), 1, 'glass', lone=True)
        for d in (1, -1):
            for t in (.18, .5, .8):
                p = h.at(t, .60)
                s.put(box(p.x, d * (p.y - .02), p.z, .5, .16, .22, skip='y' if d > 0 else 'Y'), dark(), 1, 'drain', lone=True)


def broken(s):
    L, hy, B = SIZES[2]
    h = Hull(L, B, hy * 2, 4, 1.4)
    old = steel(hexa(0x8a6a55), rust=.95, wear=.85, streak=1.0, dusty=.1, dust=SALT, foot=0, bev=.03)
    low = steel(hexa(0x4a3a30), rust=1.0, wear=.9, streak=.8, dusty=0, foot=0, wet=2.6, bev=.03)
    rib, void = rusty(1.0, dusty=0), burnt(.95, .1)
    deck = wood((.24, .19, .14, 1), boards=.18, dusty=.2, dust=SALT)
    lod = max(0, s.lod)
    for part, (t0, t1, yaw, pitch, roll, dy) in enumerate(((0, .52, .02, .17, .05, -.8), (.56, 1, -.09, .27, -.055, -.4))):
        s.frame = T(0, 0, dy) @ R('Z', math.degrees(yaw)) @ turned(pitch, roll)
        cutter = t1 if part == 0 else t0

        def torn(p, d=1 if part == 0 else -1, c=h.at(cutter, .5).x):
            q = p.copy()
            e = np.clip(1 - np.abs(q[:, 0] - c) / 5.0, 0, 1)
            q[:, 0] += d * e * (1.3 * np.sin(q[:, 2] * 1.9 + part) + .8 * np.sin(q[:, 2] * 4.7 + q[:, 1]) - 1.2)
            q[:, 1] *= 1 + .06 * e * np.sin(q[:, 2] * 2.2)
            return q
        inv = s.frame.inverted()
        fr = s.frame
        s.warp = lambda p, inv=np.array(inv), fr=np.array(fr), f=torn: f(p @ inv[:3, :3].T + inv[:3, 3]) @ fr[:3, :3].T + fr[:3, 3]
        bands = [(0, .42, (4, 4, 2, 1), low, 'wlow', .16), (.42, 1, (5, 5, 3, 2), old, 'wbody', .7)]
        shell(s, h, bands, (24, 24, 12, 6), 3, t0, t1)
        lining(s, h, bands, (24, 24, 12, 6), t0, t1, (4, 4, 2, 1), 1 - part, old)
        if not part:
            transom(s, h, bands, 'wtrans')
        decking(s, h, 1.0, (24, 24, 12, 6), 3, deck, old, 'w', t0, t1, (.3, .5), .30, True)
        s.warp = None
        d = -1 if part else 1
        e = cutter
        for i in range(6 if s.lod < 1 else 3 if s.lod < 2 else 0):
            t = e + d * .006 * (i - 1)
            p, q = h.at(t, .97), h.at(t, .2)
            for w in (1, -1):
                s.put(beam(rect(.16, .22), (q.x, w * q.y * .96, q.z), (p.x + d * 2 * rnd(i, w), w * p.y * .97, p.z - 3 * rnd(i, w, 2)), caps=(False, True)), rib, 2, 'rib', .5)
        c = h.at(e - d * .035, .5)
        for i, z in enumerate((3.4, 6.2)):
            s.put(sheet(lambda u, w: np.c_[c.x + d * (w * 3.2 - 1.2 + .5 * np.sin(u * 17 + i)), (u - .5) * 2 * B * .84, 0 * u + z - .7 * w ** 2], (10, 10, 5, 2)[s.lod + 1], (2, 2, 1, 1)[s.lod + 1], thick=.10, rim=s.lod < 1), old, 2, 'tween', .3, 30)
        face = [(c.x - d * .8, -B * .90, 1.0), (c.x - d * .8, B * .90, 1.0), (c.x - d * .8, B * .95, h.D - 1), (c.x - d * .8, -B * .95, h.D - 1)]
        s.put(plate(face if d > 0 else face[::-1], .05, sides=False, two=False), void, 3, 'void', .3)
        if part:
            hatch(s, L * .42, h.D - .9, 9, 7, 'tarpw', True)
            s.put(tube([(L * .62, 0, h.D - 1), (L * .62, -.4, h.D + 11)], [.34, .16], s.seg(8, 4), 3 if s.lod < 2 else 1), old, 3, 'wpost', .6)
            s.put(tube([(L * .62, -1, h.D + 1), (L * .36, -4.4, h.D + 3.2)], [.16, .10], s.seg(6, 3)), old, 2, 'wboom', .6)
        else:
            hatch(s, -L * .24, h.D - .9, 9, 7, 'tarpw', True)
            hatch(s, -L * .62, h.D - .9, 7, 6.4, 'tarpw', True)
    s.frame = Matrix()


def turned(pitch, roll):
    """Old order of the game: about x by pitch, then about z by roll."""
    return R('X', math.degrees(pitch)) @ R('Y', -math.degrees(roll))


def house(s, v):
    hx, hy, hz = SIZES[v]
    old = v == 5
    wall = steel(hexa(0x9a8878), rust=.9, wear=.8, streak=1.0, dusty=.1, dust=SALT, foot=.3) if old else white()
    trim = rusty(1.0, dusty=.05) if old else steel(hexa(0x8a5a35), rust=.3, wear=.3, dusty=.05, dust=SALT, foot=0)
    glass = burnt(1, 0) if old else pane()
    tag = 'x' if old else ''
    s.frame = T(0, 0, -.6) @ R('Z', -1.7) @ turned(.19, .05) if old else Matrix()
    w, d, h1 = hx * 2, hz * 2, 2.9

    def storey(x, z, a, b, hh, kind):
        for turn, long, off in ((0, a, b / 2), (180, a, b / 2), (90, b, a / 2), (-90, b, a / 2)):
            tiles = max(1, round(long / (3.8 if kind == 'port' else 3.45))) if s.lod < 2 else 1
            m = T(x, 0, z) @ R('Z', turn) @ T(-long / 2, -off, 0)
            s.put(strip([(0, 0), (0, hh)], [0, 1], long, tiles).at(m), wall, 3, kind + tag, 1.0 if not old else .7)
            if s.lod < 0:
                part = long / tiles
                for i in range(tiles):
                    if kind == 'port':
                        for q in (.25, .75):
                            c = facing((part * (i + q), 0, 1.45), (0, -1, 0))
                            s.detail(lathe([(.36, -.02), (.36, .03), (.25, .03)], 20).at(m, c), trim)
                            s.detail(lathe([(.26, .004), (0, .004)], 20).at(m, c), glass)
                        s.detail(box(part * (i + .5), -.008, .98, .74, .03, 1.86).at(m), wall)
                        s.detail(box(part * (i + .5) + .25, -.03, 1.0, .05, .05, .16).at(m), iron_())
                    else:
                        for q in (1 / 6, .5, 5 / 6):
                            s.detail(box(part * (i + q), -.006, 1.52, .98, .03, 1.06).at(m), trim)
                            s.detail(box(part * (i + q), -.014, 1.52, .84, .03, .92).at(m), glass)
                    s.detail(box(part * (i + .5), -.004, .10, part, .02, .12).at(m), trim)
        slab(s, x, 0, z + hh + .12, a + .9, b + .9, .12, planks() if not old else wood((.2, .15, .11, 1), boards=.18), 'deckh' + tag, 3, .5, (4, 4), rim=trim, far=old)

    def fence(x, z, a, b):
        c = [(x - a / 2, -b / 2, z), (x + a / 2, -b / 2, z), (x + a / 2, b / 2, z), (x - a / 2, b / 2, z)]
        s.rail(c, wall, 1.0, True, 1.9, kick=False)
    storey(0, 0, w, d, h1, 'port')
    if old:
        s.put(sheet(lambda u, q: np.c_[(u - .5) * w, (.5 - q) * d, 0 * u], 1, 1), wall, 3, 'under', .15)
    storey(.5, h1 + .12, w - 4, d - 3.4, h1, 'port')
    storey(w * .16, 2 * h1 + .24, w * .42, d - 5, 2.6, 'bridge')
    if old:
        s.warp = crumple(.25, 1.6, 5)
    fence(0, h1 + .12, w + .6, d + .6)
    fence(.5, 2 * h1 + .24, w - 3.4, d - 1)
    s.warp = None
    s.put(box(w * .16, 0, 2 * h1 + .75, 2.6, d + .4, 1.0, 4 if s.lod < 2 else 1, skip='z'), wall, 3, 'wing' + tag, .7)
    s.put(box(w * .16, 0, hy * 2 + .4, .2, .2, 3.6, skip='z'), trim, 3, 'mast' + tag)
    s.put(box(w * .16, 0, hy * 2 + 1.5, .1, 3, .1), trim, 2, 'yard' + tag)
    s.put(box(w * .16 + .25, 0, hy * 2 + .9, .25, 1.5, .28), white() if not old else trim, 2, 'radar' + tag)
    fx, fy, fr = -w * .24, 2 * h1 + .2, min(1.5, hz * .24)
    n = (36, 14, 9, 6)[s.lod + 1]
    black, band = burnt(.95, .1), steel(hexa(0xb23a2a if v == 3 else 0xc9a13a), rust=.3, wear=.3, streak=.8, dusty=0, foot=0)
    ring_ = lambda z, r, x: [(x + r * 1.25 * math.cos(q), r * .92 * math.sin(q), z) for q in np.linspace(0, TAU, n + 1)[:-1]]
    zs = [(fy, 1.05, 0), (fy + 2.6, 1.0, -.2), (fy + 3.9, .99, -.33), (fy + 5.6, .96, -.5)]
    for i, (a, b) in enumerate(zip(zs, zs[1:])):
        mat = trim if old else (white(), band, black)[i]
        s.put(loft([ring_(q[0], fr * q[1], fx + q[2]) for q in (a, b)], [fold(j / n * 2) for j in range(n + 1)], PI * fr, b[0] - a[0], caps=(False, False)), mat, 3, f'fun{i}{v if i == 1 else ""}{tag}', .6, 50)
    s.put(lathe([(fr * .97, 0), (fr * .86, .01)], n).at(T(fx - .5, 0, fy + 5.6), S(1.25, .92, 1)), black, 1, 'lip', .4)
    s.put(lathe([(fr * .9, 0), (0, 0)], n).at(T(fx - .5, 0, fy + 5.59), S(1.25, .92, 1)), burnt(1, 0), 3, 'soot', .3)
    for d_ in (1, -1):
        if old and d_ > 0:
            continue
        boat(s, h1, hz, d_, old, trim)
    for i, (x, y) in enumerate(((w * .38, hz - 1.4), (w * .38, -hz + 1.4), (-w * .42, hz - 1.6), (-w * .42, -hz + 1.6))):
        s.put(tube([(x, y, h1), (x, y, h1 + 1.6), (x + .2, y, h1 + 2.0), (x + .75, y, h1 + 2.1)], [.22, .22, .28, .42], (16, 8, 5, 4)[s.lod + 1], caps=(False, True)), wall, 2, 'cowl' + tag, .7, 70)
    if not old:
        panel(s, 'MARLENE' if v == 3 else 'ADELINE', '', T(w * .16 + w * .21 + .02, 0, 2 * h1 + .24 + .45) @ R('Z', 90) @ R('X', 90), 3.4, 0x6b4526, 0xe9dfb8, f'name{v}', .15, res=1.1, lods=1, rust=.1)
    s.frame = Matrix()


def boat(s, h1, hz, d, old, trim):
    """Lifeboat under its canvas, hung between two davits."""
    nu, nv = ((16, 10), (7, 4), (5, 3), (3, 2))[s.lod + 1]
    r = lambda t: np.sqrt(np.maximum(0, 1 - t ** 4))
    c = -(hz - .4) * d
    skin = lambda u, q: np.c_[-1 + (2 * u - 1) * 3, c - np.cos(PI * q) * .95 * r(2 * u - 1), h1 + 1.95 - np.sin(PI * q) * .95 * r(2 * u - 1)]
    s.put(sheet(skin, nu, nv).back(), trim if old else wood((.3, .22, .15, 1), paint=hexa(0xece8da), peel=.25, boards=.15, dusty=0), 3 if d > 0 else 2, 'boat' + ('x' if old else ''), .8, 60)
    top = lambda u, q: np.c_[-1 + (2 * u - 1) * 3, c + (2 * q - 1) * .97 * r(2 * u - 1), h1 + 1.96 + .27 * np.cos((2 * u - 1) * 1.4) * (1 - np.abs(2 * q - 1))]
    s.put(sheet(top, nu, 2), plain((.19, .20, .15, 1), .92, spread=.3, scale=6, dusty=.1, dust=SALT), 3 if d > 0 else 2, 'canvas', .6, 60)
    for x in (-3.2, 1.2):
        s.put(tube([(x, c + d * 1.1, h1), (x, c + d * 1.0, h1 + 2.6), (x, c, h1 + 3.1)], .07, (8, 5, 3)[min(2, s.lod + 1)], caps=(False, False)), trim, 2, 'davit' + ('x' if old else ''))
        s.put(tube([(x, c, h1 + 3.1), (x * .94, c, h1 + 2.05)], .02, 3, caps=(False, False)), rope(), 1, 'fall2')


def build(s):
    s.kind('ship', end=9000, mid=120, far=600, more=f', size: {SIZES}')
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: freighter(q, v), ground=False)
    s.make('v2', broken, ground=False)
    for v in (3, 4, 5):
        s.make(f'v{v}', lambda q, v=v: house(q, v), ground=False)


if __name__ == '__main__':
    shop = Shop('ship')
    build(shop)
    shop.finish(zoom=(('ship:v0', 30, 10, 20, -4, 12, 38), ('ship:v3', 40, 10, 0, 0, 5, 22), ('ship:v0', -20, 4, 44, -5, 8, 24)))
