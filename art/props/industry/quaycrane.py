import math

import numpy as np
from yard import *  # noqa: F403

DECK, TURN = 4.35, 4.80


def green():
    return coat(0x5f716c, rust=.46, wear=.42, streak=.9, dusty=.15)


def cream_():
    return coat(0xb9ad8c, rust=.40, wear=.34, streak=1.0, dusty=.15)


def portal(s, dead=False):
    m, sub = green(), 1 if not dead else 3 if s.lod < 2 else 2
    for x in (1, -1):
        for y in (1, -1):
            s.put(beam(rect(.32, .32), (x * 1.85, y * 1.85, .50), (x * 1.42, y * 1.42, DECK - .18), (0, y, 0), 1, sub, (dead, dead)), m, 3, 'leg', 1.1)
            s.put(box(x * 1.85, y * 1.85, .36, .95, .34, .40), iron(), 3, 'bogie', 1.1)
            for e in (-.27, .27):
                s.put(lathe([(.21, -.07), (.24, -.05), (.21, .02), (.21, .09), (0, .09)] if s.lod < 1 else [(.22, -.06), (.22, .09), (0, .09)], s.seg(10, 5)).at(facing((x * 1.85 + e, y * 1.95, .21), (0, y, 0))), iron(), 2, 'truck')
        s.put(beam(rect(.22, .28), (-1.85, x * 1.85, .74), (1.85, x * 1.85, .74), (0, 0, 1), 1, sub, (dead, dead)), m, 3, 'sill', .9)
    at = lambda i, t: ((1.85 - .43 * t) * (1, 1, -1, -1)[i % 4], (1.85 - .43 * t) * (1, -1, -1, 1)[i % 4], .5 + (DECK - .68) * t)
    for i in range(4):
        out = Vector(at(i, .5)) + Vector(at(i + 1, .5))
        if i % 2:
            continue
        s.strut(at(i, .12), at(i + 1, .92), .13, m, 'brace', .014, (out.x, out.y, 0), 3, sub=sub, thin=True)
        s.strut(at(i + 1, .12), at(i, .92), .13, m, 'brace', .014, (out.x, out.y, 0), 3, sub=sub, thin=True)
    for i in (1, 3):
        for a, b in ((0, 1), (1, 0)):
            p, q = Vector(at(i + a, .62)), Vector(at(i + a, .98)).lerp(Vector(at(i + b, .98)), .32)
            s.strut(p, q, .13, m, 'brace', .014, (p.x, 0, 0), 2)
    s.put(box(0, 0, DECK, 3.5, 3.5, .34), m, 3, 'deck', .7)
    s.detail(studs([(x, -1.75, DECK + z) for x in np.linspace(-1.65, 1.65, 24) for z in (-.11, .11)], (0, -1, 0), .018, .012), m)
    s.rail([(-1.7, -1.7, DECK + .17), (1.7, -1.7, DECK + .17), (1.7, 1.7, DECK + .17), (-1.7, 1.7, DECK + .17)], iron(), 1.0, True, 1.7, kick=False)
    s.ladder((-1.55, 1.90, .9), (-1.30, 1.56, DECK + .2), iron(), out=(0, 1, .1), wide=.4)
    s.put(lathe([(1.12, .17), (1.12, .30), (.98, .34), (.98, .45)] if s.lod < 1 else [(1.1, .17), (1.0, .45)], s.seg(18, 6)).at(T(0, 0, DECK)), iron(), 2, 'ring')
    s.detail(studs([(math.cos(a) * 1.05, math.sin(a) * 1.05, DECK + .31) for a in np.linspace(0, TAU, 33)[:-1]], (0, 0, 1), .025, .03, hexed=True), iron())


def upper(s, dead=False):
    m, house, tag, sub = green(), cream_() if not dead else charred(0xb9ad8c), 'x' if dead else '', 1 if not dead or s.lod == 2 else 2
    s.put(box(0, .35, .09, 2.5, 3.7, .20), m, 3, 'bed', .8)
    q = cabin(s, T(0, .75, .19), 2.2, 2.6, 2.35, [house] * 4, ['hf' + tag, 'hb' + tag, 'hs' + tag, 'hs' + tag], waves=(0, .012, .012, .012))
    frame, glass = coat(0x4a5550, rust=.4) if not dead else charred(), pane() if not dead else burnt(1, 0)
    windows(s, q[0], ((.62, 1.42), (1.58, 1.42)), .80, .92, frame, glass, 1)
    windows(s, q[2], ((.55, 1.5),), .72, .72, frame, glass, 1)
    s.detail(box(1.95, -.02, .98, .78, .06, 1.8).at(q[2]), frame)
    s.detail(box(1.1, -.004, .42, 2.0, .02, .03).at(q[0]), frame)
    s.put(sheet(lambda u, w: np.c_[(u - .5) * 2.55, .75 + (w - .5) * 2.95, 2.56 + .30 * (1 - np.abs(2 * u - 1))], 2, 1, thick=.06), coat(0x6d6c66, rust=.6, streak=.6), 3, 'roof', .7, 20)
    for d in (.75 - 1.3, .75 + 1.3):
        p = [(-1.1, d, 2.52), (1.1, d, 2.52), (0, d, 2.80)]
        s.put(plate(p if d < .75 else p[::-1], .02, sides=False, two=False), house, 2, 'gable' + tag)
    s.put(box(0, 2.42, .72, 2.3, .72, 1.05), concrete((.30, .29, .27, 1), dusty=.2, dust=DUST), 3, 'weight', .9)
    root, tip = Vector((0, -1.05, .50)), Vector((0, -8.6, 6.1))
    ax = (tip - root).normalized()
    nx, nz = Vector((1, 0, 0)), Vector((1, 0, 0)).cross(ax)

    def at(i, t):
        w = (.50 + (.17 - .50) * t) * min(1, .45 + t * 5)
        return tuple(root + (tip - root) * t + nx * w * (1, -1, -1, 1)[i % 4] + nz * w * (1, 1, -1, -1)[i % 4])
    lv = [0, .09, .19, .29, .38, .47, .56, .65, .74, .82, .91, 1]
    mast(s, at, 4, lv, .10, .055, m, 'jib', 'Z', sub, far=[0, .11, .40, .70, 1], fat=1.4)
    s.put(lathe([(.10, -.09), (.30, -.09), (.24, 0), (.30, .09), (.10, .09)] if s.lod < 1 else [(.05, -.09), (.30, -.08), (.30, .08), (.05, .09)], s.seg(12, 5)).at(T(*tip), R('Y', 90)), iron(), 3, 'sheave')
    apex = Vector((0, .6, 4.6))
    for d in (1, -1):
        s.put(beam(rect(.13, .13), (d * .85, 1.55, 2.62), apex + Vector((d * .08, 0, 0)), (1, 0, 0), 1, sub), m, 3, 'aframe')
        s.put(beam(rect(.13, .13), (d * .85, -.45, 2.62), apex + Vector((d * .08, 0, 0)), (1, 0, 0), 1, sub), m, 2, 'aframe')
        if not dead:
            s.rod([apex + Vector((d * .10, 0, .05)), tip + Vector((d * .15, .15, .12))], .02 if s.lod < 1 else .032, dark(), 3, 2, '@stay', caps=(False, False), low=3)
    if not dead:
        for d in (1, -1):
            s.rod([tip + Vector((d * .06, -.27, 0)), (d * .06, -8.87, -1.25)], .018 if s.lod < 1 else .035, dark(), 3, 2 if d > 0 else 1, '@stay', caps=(False, False), low=3)
    hook = T(0, -8.87, -1.5) if not dead else T(1.4, -9.3, 1.9)
    s.put(lathe([(.08, -.30), (.21, -.16), (.21, .16), (.08, .28)] if s.lod < 1 else [(.12, -.28), (.21, 0), (.1, .26)], s.seg(9, 4)).at(hook, S(.6, 1, 1)), coat(0xb98a30, rust=.4, wear=.5), 2, 'block', 1.3)
    s.put(tube([(0, 0, -.28), (0, 0, -.42), (0, .10, -.52), (0, .08, -.66), (0, -.06, -.70), (0, -.14, -.60)], .04, s.seg(6, 3)).at(hook), iron(), 1, 'hook')
    if not dead:
        panel(s, '3 t', '', T(1.115, 1.45, 2.05) @ R('Z', 90) @ R('X', 90), .7, 0xb9ad8c, 0x2a2d2b, 'load', .45, res=1.3, lods=1, rust=.3)


def whole(s, slew):
    portal(s)
    s.frame = T(0, 0, TURN) @ R('Z', slew)
    upper(s)
    s.frame = Matrix()


def fallen(s):
    s.warp = chain(bend(.55, 93, 'Y', 1.7, 3), crumple(.13, 1.5, 5), ground_out(-.04))
    portal(s, True)
    s.frame = T(0, 0, TURN) @ R('Z', 9)
    upper(s, True)
    s.frame, s.warp = Matrix(), None


def build(s):
    s.kind('quaycrane', end=3000, mid=45, far=200, topple=True, more=', looks: [0, 0]')
    s.make('v0', lambda q: whole(q, 14))
    s.make('v1', lambda q: whole(q, -17))
    s.make('v0x', fallen)
    s.make('v1x', fallen)
