import math

import numpy as np
from oil import *  # noqa: F403


def slab(s):
    s.put(box(0, 0, .09, 3.2, 1.72, .22, skip='z'), concrete(dusty=.5), 3, 'slab', .55)


def whole(s, v):
    slab(s)
    for y in (-.62, .62):
        s.put(beam(ibeam(.13, .16, .012, s.lod), (-1.5, y, .28), (1.5, y, .28), caps=(s.lod < 1, s.lod < 1), skip=(0,) if s.lod > 0 else ()), iron(), 3, 'skid')
    for x in (-1.2, 0, 1.2):
        s.put(beam(rect(.06, .12), (x, -.62, .29), (x, .62, .29), caps=(False, False)), iron(), 1, 'cross')
    z = .62
    for i, (y, r, c) in enumerate(((-.52, .13, 'G'), (.06, .11, 'C'), (.56, .13, 'R' if v else 'G'))):
        line(s, [(-1.6, y, z), (1.6, y, z)], r, c, 9, 3, 1, caps=(False, False), low=4)
        for d in (-1, 1):
            joint(s, (1.6 * d, y, z), (d, 0, 0), r, 10, lods=2)
        for x in (-1.2, 1.2):
            s.put(box(x, y, .42, .06, .05, .16, skip='zZ'), iron(), 1, 'post')
            s.detail(tube([(x, y - r - .01, .40), (x, y - r - .01, z), (x, y, z + r + .012), (x, y + r + .01, z), (x, y + r + .01, .40)], .012, 5), iron())
        x = (-.75, .05, .80)[(i + v) % 3]
        gate_valve(s, (x, y, z), (1, 0, 0), r, iron(), red() if (i + v) % 2 == 0 else cream(), share=f'gv{(i + v) % 2}', stem=.7, lods=3)
        g = x + (.62 if x < .5 else -.62)
        s.rod([(g, y, z + r - .01), (g, y, z + r + .30)], .018, iron(), 4, 2, 'gs', caps=(False, False), low=3)
        gauge(s, (g, y, z + r + .38), (0, -1, .15) if i < 2 else (.3, 1, .15), .10, iron())
    line(s, [(-.35, -.52, z), (-.35, -.52, 1.02), (-.35, -.40, 1.12), (-.35, .44, 1.12), (-.35, .56, 1.02), (-.35, .56, z)], .06, 'G', 7, 2, 1, caps=(False, False), low=4)
    s.put(lathe([(.10, -.16), (.13, -.10), (.13, .10), (.10, .16)], s.seg(9)).at(T(-.35, 0, 1.12), R('X', 90)), red(), 1, 'check')
    if v == 0:
        line(s, [(1.05, .06, z), (1.05, .06, 1.62)], .062, 'C', 8, 2, 1, low=4)
        s.put(lathe([(.11, 0), (.11, .16), (.06, .24), (.06, .34), (0, .35)], s.seg(9)).at(T(1.05, .06, 1.42)), red(), 2, 'cap')
    else:
        s.put(box(1.28, .06, 1.15, .28, .20, .42), grey(), 2, 'case')
        s.put(box(1.28, .06, .72, .05, .05, .50, skip='zZ'), iron(), 2, 'stick')
        s.detail(box(1.28, -.045, 1.20, .18, .012, .14), pane())
    panel(s, 'M-3' if v == 0 else 'M-7', 'PIPELINE', T(0, -.70, .27) @ R('X', 90), .46, 0xd6c27a, 0x211f1c, f'tag{v}', .5, res=2.0, lods=1)


def broken(s, v):
    iron_, red_, fire = iron(), red(), burnt(.4, .3)
    slab(s)
    s.warp = chain(crease(.05, .8, v), crumple(.10, .9, v + 3, .12))
    for y in (-.62, .62):
        s.put(beam(ibeam(.13, .16, .012, max(1, s.lod)), (-1.5, y, .28), (1.5, y, .28), sub=(5, 5, 3, 2)[s.lod + 1]), iron_, 3, 'xskid')
    ends = (((-1.6, -.52, .60), (-.9, -.52, .58), (-.35, -.62, .42), (.1, -.9, .22)), ((-1.6, .06, .55), (-.8, .06, .60), (0, .16, .72), (.5, .32, 1.02), (.7, .4, 1.3)), ((1.6, .56, .38), (.9, .50, .30), (.2, .75, .24)), ((1.55, -.35, .24), (.8, -.15, .22), (.3, .1, .24)))
    for i, p in enumerate(ends):
        s.rod(p if s.lod < 2 else (p[0], p[-1]), .125, (fire, iron_)[i % 2], 9, 3, f'xl{i}', low=4, caps=(False, s.lod < 2))
        joint(s, p[0], Vector(p[0]) - Vector(p[1]), .125, 10, lods=2)
    s.warp = None
    gate_valve(s, (-.95, -.53, .56), (1, .1, 0), .13, iron_, red_, (.2, -.5, 1), 'gv0', 2)
    gate_valve(s, (.95, -.98, .30), (.4, 1, 0), .12, iron_, red_, (1, -.3, .25), 'gv0', 2)


def build(s):
    s.kind('valves', end=600, mid=22, far=75, res=1.15)
    for v in (0, 1):
        s.make(f'v{v}', lambda q, v=v: whole(q, v))
    for v in (0, 1):
        s.make(f'v{v}x', lambda q, v=v: broken(q, v))
