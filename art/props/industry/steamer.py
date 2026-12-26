import math

import numpy as np
from yard import *  # noqa: F403

AXIS, BR = 2.62, .84


def looks(state):
    if state:
        return charred(), charred(0x7a2a22), 'x'
    return black(), coat(0x7e2c22, rust=.42, wear=.4, oil=.3), ''


def boiler(s, skin, tag, state):
    if state == 2:
        lod = max(0, s.lod)
        nu, nv = ((14, 9), (8, 5), (5, 3))[lod]
        s.put(ripped([(x, BR) for x in np.linspace(.6, 6.2, nv + 1)], lambda x: .8 * float(smooth(1.0, 3.2, x) * smooth(6.1, 4.6, x)), lambda x: .01 + .14 * float(smooth(1.4, 3.2, x) * smooth(6.0, 4.4, x)) * (1 + .5 * math.sin(x * 7)), nu, nv, .05, 28, 1.1, crease(.022, .9, 4) if lod < 2 else None, rim=lod < 1).at(T(0, 0, AXIS)), skin, 3, 'rip', .6, 32)
        if s.lod < 2:
            for i in range(7 if s.lod < 1 else 4):
                a = i * TAU / 7
                p = (0, math.cos(a) * .42, AXIS + math.sin(a) * .42)
                s.put(tube([(.7, p[1], p[2]), (2.6, p[1] * 1.1, p[2]), (3.8, p[1] * (1.5 + rnd(i)), p[2] + .5 * rnd(i, 2)), (5.6 - rnd(i, 3), p[1] * 1.4, p[2] - .1)], .035, s.seg(5, 3), caps=(False, False)), iron(), 2, 'flue', .6)
        s.put(lathe([(BR * .98, 0), (0, 0)], s.seg(14, 5)).at(facing((.75, 0, AXIS), (1, 0, 0))), burnt(1, 0), 2, 'plate', .4)
    else:
        round_x(s, .6, 6.2, 0, AXIS, BR, skin, 'boil' + tag, tile=2)
        s.detail(total([lathe([(BR - .01, -.045), (BR + .013, -.04), (BR + .013, .04), (BR - .01, .045)], 56).at(T(x, 0, AXIS), R('Y', 90)) for x in (.75, 1.85, 2.95, 3.85, 4.95, 6.1)]), skin)
    round_x(s, 6.2, 7.7, 0, AXIS, BR + .05, skin, 'smoke' + tag)
    s.detail(studs([(x, math.cos(a) * (BR + .05), AXIS + math.sin(a) * (BR + .05)) for x in (6.28, 7.62) for a in np.linspace(0, TAU, 41)[:-1]], [(0, math.cos(a), math.sin(a)) for _ in (0, 1) for a in np.linspace(0, TAU, 41)[:-1]], .02, .012), skin)
    s.put(lathe([(BR + .05, 0), (BR - .1 if state < 2 else 0, 0)], s.seg(16, 6), start=-PI / 2).at(facing((6.2, 0, AXIS), (-1, 0, 0))), skin, 3, 'shoulder' + tag)
    door = facing((7.7, 0, AXIS), (1, 0, 0))
    s.put(lathe([(BR + .05, 0), (.72, .02), (.62, .13), (.30, .21), (0, .23)] if s.lod < 1 else [(BR + .05, 0), (.62, .12), (0, .22)] if s.lod < 2 else [(BR + .05, 0), (0, .2)], s.seg(16, 6), start=-PI / 2).at(door), skin, 3, 'door' + tag, 1.0, 50)
    s.detail(total([box(0, z, .15, 1.2, .07, .08).at(door) for z in (-.28, .28)]), skin)
    s.detail(tube([(math.cos(a) * .15, math.sin(a) * .15, .27) for a in np.linspace(0, TAU, 17)[:-1]], .015, 6, closed=True).at(door), iron())
    s.put(box(1.05, 0, 2.02, 1.6, 1.72, 1.5, skip='zZ'), skin, 3, 'fire' + tag, .7)
    lean = R('X', 14) if state == 2 else Matrix()
    s.put(lathe([(.36, -.1), (.25, .12), (.23, .5), (.31, .68), (.24, .68), (.2, .5), (0, .5)] if s.lod < 1 else [(.32, -.1), (.24, .4), (.31, .68), (0, .62)], s.seg(13, 5)).at(T(7.05, 0, AXIS + BR), lean), skin, 3, 'stack' + tag)
    for x, r in ((5.2, .36), (3.3, .42)):
        if state == 2 and x < 4:
            continue
        s.put(lathe([(r, -.14), (r, .20), (r * .82, .36), (r * .4, .46), (0, .48)] if s.lod < 1 else [(r, -.14), (r, .22), (0, .48)], s.seg(12, 5)).at(T(x, 0, AXIS + BR)), skin, 3, 'dome' + tag, 1, 50)
    if s.lod < 1 and state < 2:
        s.put(lathe([(.05, 0), (.05, .22), (.03, .30), (0, .30)], 6).at(T(2.3, 0, AXIS + BR - .02)), coat(0x9a7a3a), 1, 'whistle')
        s.put(box(2.3, .22, AXIS + BR + .06, .22, .14, .26), iron(), 1, 'whistleb')


def gear(s, skin, red, tag, state):
    s.put(box(3.4, 0, 1.13, 9.2, 1.12, .40, 2 if s.lod < 2 else 1), red, 3, 'frame' + tag, .7)
    s.put(box(8.02, 0, 1.12, .16, 2.5, .50), red, 3, 'beam' + tag)
    for d in (1, -1):
        s.put(box(4.15, d * 1.10, 1.78, 7.3, .58, .07, 2 if s.lod < 2 else 1, skip='yY' if s.lod > 1 else ''), skin, 3, 'board' + tag, .8)
        for x in (1.0, 2.5, 4.0, 5.5):
            wheel(s, x, .82, .70, d, red, 'drv' + tag, 13, .15, True)
        wheel(s, 7.45, .80, .45, d, red, 'pony' + tag, 9)
        s.put(tube([(6.25, d * 1.08, 1.02), (7.35, d * 1.08, 1.02)], .37, s.seg(12, 5)), skin, 3, 'cyl' + tag)
        s.put(tube([(6.15, d * 1.02, 1.55), (7.45, d * 1.02, 1.55)], .21, s.seg(9, 4)), skin, 2, 'chest' + tag)
        bright = iron() if state else coat(0x6b6a66, rust=.3, wear=.5, metal=.6, rough=.4, oil=.4)
        s.put(box(3.25, d * .93, .52, 4.8, .06, .15), bright, 3 if state < 2 or d > 0 else 1, '@rod')
        if state == 2 and d < 0:
            s.put(beam(rect(.06, .13), (4.0, d * 1.02, .55), (5.6, d * 1.5, .06), (0, 0, 1)), bright, 2, '@rod2')
        else:
            s.put(beam(rect(.06, .13), (4.0, d * 1.0, .55), (6.05, d * 1.08, 1.0), (0, 0, 1)), bright, 2, '@rod2')
        s.put(beam(rect(.09, .05), (5.1, d * 1.08, 1.20), (6.3, d * 1.08, 1.20), (0, 0, 1)), bright, 1, '@slide')
        s.put(box(5.95, d * 1.08, 1.02, .24, .10, .36), bright, 1, '@cross')
        s.put(beam(rect(.045, .07), (4.0, d * 1.08, .95), (4.75, d * 1.08, 1.28), (0, 0, 1)), bright, 1, '@link')
        s.put(beam(rect(.045, .07), (4.75, d * 1.08, 1.5), (6.2, d * 1.04, 1.55), (0, 0, 1)), bright, 1, '@link')
        s.put(plate([(4.65, d * 1.10, 1.15), (4.88, d * 1.10, 1.15), (4.92, d * 1.10, 1.4), (4.86, d * 1.10, 1.68), (4.68, d * 1.10, 1.68), (4.72, d * 1.10, 1.4)][::1 if d < 0 else -1], .06), bright, 1, '@quad')
        s.put(lathe([(.10, 0), (.23, .25), (0, .33)], s.seg(10, 5)).at(facing((8.08, d * .88, 1.06), (1, 0, 0))), iron(), 2, '@buff')
        s.put(lathe([(.10, -.16), (.14, .0), (.12, .02), (0, .02)], s.seg(9, 5)).at(facing((8.16, d * .78, 1.62), (1, 0, 0))), coat(0x2a2d2e) if not state else charred(), 1, 'lamp' + tag)
        s.detail(disc(.11, .004, 18).at(facing((8.185, d * .78, 1.62), (1, 0, 0))), coat(0xc8c2a8, rust=.1))
        if s.lod < 2 and state < 2:
            s.rod([(.7, d * .94, 3.05), (6.5, d * .84, 3.05), (6.9, d * .90, 2.3)], .022, iron(), 4, 1, '@hand', caps=(False, False), low=3)
            s.rod([(1.6, d * .98, 2.05), (3.1, d * .98, 2.05), (3.5, d * 1.05, 1.82)], .055, skin, 6, 2, 'feed' + tag, caps=(False, False), low=3)
            s.rod([(5.8, d * .55, AXIS + .72), (6.55, d * .86, 2.7), (6.8, d * .94, 1.7)], .09, skin, 6, 1, 'steam' + tag, caps=(False, False), low=3)
        s.put(plate([(-1.62, d * 1.30, .42), (-.95, d * 1.30, .42), (-.95, d * 1.30, 1.3), (-1.62, d * 1.30, 1.3)][::1 if d < 0 else -1], .04), red, 1, 'step' + tag)
    if s.lod < 1:
        s.put(lathe([(.15, 0), (.15, .42), (.09, .47), (.09, .55), (.15, .60), (.15, .95), (0, 1.0)], s.seg(10, 5)).at(T(3.7, -1.02, 1.85)), skin, 1, 'pump' + tag)


def cab(s, skin, tag, state):
    if state == 2:
        s.warp = crumple(.12, 1.0, 5)
    for d in (1, -1):
        m = T(-.6, 0, 1.35) @ R('Z', 0 if d < 0 else 180)
        wall(s, m @ T(-.95, -1.36, 0), 1.9, 1.32, skin, 'side' + tag, 3, 1.1)
        wall(s, (m @ T(-.95, -1.32, 0)) @ T(1.9, 0, 0) @ R('Z', 180), 1.9, 1.32, skin, 'sidein' + tag, 3, .4)
        rim(s, m @ T(-.95, -1.36, 0), 1.9, 1.32, skin, 'stop' + tag, .04)
        s.put(box(.24, d * 1.34, 3.10, .24, .05, .90, skip='zZ'), skin, 2, 'post' + tag)
        s.put(box(-1.48, d * 1.34, 3.10, .13, .05, .90, skip='zZ'), skin, 2, 'post' + tag)
        s.rod([(-1.62, d * 1.38, 1.0), (-1.62, d * 1.38, 2.9)], .02, iron(), 4, 1, '@hand', caps=(False, False), low=3)
    s.detail(studs([(x, -1.36, z) for x in np.linspace(-1.5, .3, 19) for z in (1.42, 2.60)], (0, -1, 0), .013, .008), skin)
    m = T(.40, 0, 1.35)
    wall(s, m @ R('Z', 90) @ T(-1.33, 0, 0), 2.66, 2.22, skin, 'front' + tag, 3, .8)
    wall(s, m @ T(-.04, 0, 0) @ R('Z', -90) @ T(-1.33, 0, 0), 2.66, 2.22, skin, 'back' + tag, 3, .8)
    rim(s, m @ R('Z', 90) @ T(-1.33, 0, 0), 2.66, 2.22, skin, 'ftop' + tag, .04)
    for y in (-1.33, 1.33):
        s.put(box(.38, y, 2.46, .05, .03, 2.22, skip='zZ'), skin, 1, 'edge' + tag)
    glass = burnt(1, 0) if state else pane()
    windows(s, m @ R('Z', 90) @ T(-1.33, 0, 0), ((.28, 1.65), (2.38, 1.65)), .34, .55, skin, glass, 0)
    b = m @ T(-.04, 0, 0) @ R('Z', -90) @ T(-1.33, 0, 0)
    windows(s, b, ((.28, 1.65), (2.38, 1.65)), .34, .55, skin, glass, 0)
    s.detail(lathe([(.80, 0), (.80, .06), (.74, .09), (0, .09)], 36).at(b @ T(1.33, 0, 1.2), facing((0, 0, 0), (0, -1, 0))), iron())
    s.detail(total([lathe([(r, .06), (r, .14), (0, .14)], 18).at(b @ T(x, 0, z), facing((0, 0, 0), (0, -1, 0))) for x, z, r in ((1.0, 1.75, .11), (1.33, 1.82, .13), (1.62, 1.72, .10))]), coat(0xb99a4a, rust=.15))
    s.detail(box(1.33, -.10, .82, .55, .10, .42).at(b), dark())
    s.detail(tube([(.75, -.12, 1.45), (1.9, -.12, 1.5)], .03, 8).at(b), iron())
    s.put(box(-.62, 0, 1.30, 2.05, 2.64, .10), skin, 3, 'floor' + tag, .4)
    n = (24, 8, 5, 3)[s.lod + 1]
    s.put(sheet(lambda u, w: np.c_[-1.95 + 2.6 * u, (w - .5) * 2.9, 3.52 + .38 * (1 - (2 * w - 1) ** 2)], 1 if state < 2 else 2, n, thick=.05), skin, 3, 'roof' + tag, .7, 50)
    s.put(box(-.7, 0, 3.96, .8, .9, .10), skin, 1, 'vent' + tag)
    s.warp = None


def tender(s, skin, red, tag, state):
    x0, x1, z0, z1 = -8.4, -2.2, 1.2, 2.95
    s.put(box(-5.3, 0, 1.05, 6.2, 1.4, .30, 2 if s.lod < 2 else 1), red, 3, 'tframe' + tag, .7)
    for d in (1, -1):
        m = T(-5.3, 0, z0) @ R('Z', 0 if d < 0 else 180) @ T(-3.1, -1.38, 0)
        wall(s, m, 6.2, 1.75, skin, 'tside' + tag, 3, .95)
        wall(s, m @ T(6.2, .06, 0) @ R('Z', 180), 6.2, 1.75, skin, 'tin' + tag, 3, .25)
        rim(s, m, 6.2, 1.75, skin, 'ttop' + tag)
    if s.lod < 0:
        m = T(-5.3, 0, z0) @ T(-3.1, -1.38, 0)
        s.detail(studs([(x, 0, z) for x in np.linspace(.05, 6.15, 62) for z in (.06, 1.68)] + [(x, 0, z) for x in (2.07, 4.13) for z in np.linspace(.1, 1.65, 16)], (0, -1, 0), .013, .008).at(m), skin)
        s.detail(box(3.1, -.01, 1.74, 6.2, .06, .06).at(m), skin)
        s.detail(total([box(x, -.004, .87, .10, .012, 1.7).at(m) for x in (2.07, 4.13)]), skin)
    for x, q in ((x1, 90), (x0, -90)):
        wall(s, T(x, 0, z0) @ R('Z', q) @ T(-1.38, 0, 0), 2.76, 1.62, skin, 'tend' + tag, 3, .8)
    for x, q in ((x0 + .06, 90), (x1 - .06, -90)):
        wall(s, T(x, 0, z0) @ R('Z', q) @ T(-1.38, 0, 0), 2.76, 1.62, skin, 'tin' + tag, 3, .25)
        rim(s, T(x, 0, z0) @ R('Z', q) @ T(-1.38, 0, 0), 2.76, 1.62, skin, 'ttop' + tag, -.06)
    s.put(sheet(lambda u, w: np.c_[x0 + 2.0 * u, (w - .5) * 2.76, 0 * u + 2.62], 1, 1), skin, 3, 'tdeck' + tag, .6)
    s.put(lathe([(.30, 0), (.30, .16), (.33, .18), (0, .22)], s.seg(11, 5)).at(T(-7.6, 0, 2.62)), skin, 2, 'lid' + tag)
    heap(s, -4.35, 0, 2.30, 4.15, 2.72, .85 if state < 2 else .45, seed=1.0)
    for b in (-3.6, -7.0):
        for d in (1, -1):
            for x in (-.8, .8):
                wheel(s, b + x, .80, .50, d, red, 'pony' + tag, 9)
            s.put(plate([(b - 1.2, d * .98, .42), (b - .45, d * .98, .34), (b + .45, d * .98, .34), (b + 1.2, d * .98, .42), (b + 1.1, d * .98, .72), (b, d * .98, .90), (b - 1.1, d * .98, .72)][::1 if d < 0 else -1], .08, sides=s.lod < 1), iron(), 2, '@bogie')
            s.detail(total([box(b + x, -1.0, .52, .26, .08, .26) for x in (-.8, .8)] + [box(b + (i - 3) * .05, -1.0, .60, .03, .08, .22) for i in range(7)]), iron())
    s.put(box(-8.47, 0, 1.08, .12, 2.5, .42), red, 3, 'beam' + tag)
    for d in (1, -1):
        s.put(lathe([(.10, 0), (.23, .25), (0, .33)], s.seg(10, 5)).at(facing((-8.5, d * .88, 1.06), (-1, 0, 0))), iron(), 2, '@buff')
    s.ladder((-8.46, .85, .7), (-8.46, .85, 2.9), iron(), out=(-1, 0, 0), lods=1, wide=.36)


def engine(s, state):
    skin, red, tag = looks(state)
    s.row['res'] = .62 if state else 1.0
    tilt = R('X', (0, 1.7, -5.0)[state])
    s.frame = tilt
    boiler(s, skin, tag, state)
    gear(s, skin, red, tag, state)
    cab(s, skin, tag, state)
    s.frame = tilt if state < 2 else T(-.35, .30, 0) @ T(-2.2, 0, 0) @ R('Z', 4) @ T(2.2, 0, 0) @ R('X', 6)
    tender(s, skin, red, tag, state)
    if state == 0:
        for d in (1, -1):
            panel(s, 'D 407', '', T(-.62, d * 1.375, 2.12) @ R('Z', 0 if d < 0 else 180) @ R('X', 90), .85, 0x24282b, 0xc8bfa2, 'plate407', .28, res=1.3, lods=1, rust=.2)
    s.frame = tilt
    if state:
        for i in range(5):
            x, a, d = (1.5 + 1.05 * i, (rnd(i, 20) - .35) * 1.3, -1 if i % 2 else 1)
            if state == 2 and 1 < i < 4:
                continue
            c = math.cos(a)
            hole(s, (x, d * c * BR, AXIS + math.sin(a) * BR), (0, d * c, math.sin(a)), .10 + .16 * rnd(i, 60), 50 * i)
        for x, z, d, r in ((-3.7, 2.2, 1, .30), (-6.6, 1.9, -1, .24), (-.7, 1.9, 1, .18), (-5.6, 2.4, 1, .12)):
            hole(s, (x, d * 1.385, z), (0, d, 0), r, 70 * x)
    s.frame = Matrix()


def build(s):
    s.kind('steamer', end=2000, mid=45, far=190)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: engine(q, v))
    for v in (0, 1):
        s.make(f'v{v}x', lambda q: engine(q, 2))
