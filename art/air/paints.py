"""Paint schemes. Lengths in metres, z forward, y up; colours are sRGB."""
import numpy as np
from skin import BOTTOM, SIDE, TOP, fbm, noise, rgb, step

SOOT, BARE = 0x1d1b19, (0.80, 0.81, 0.82)


def base(s, color, rough=0.55, metal=0.0):
    s.lay(np.ones(len(s.P)), color, rough, metal)


def blotches(s, color, scale, share, seed, soft=0.02, where=1.0, squash=(1, 1.2, .8), rough=None):
    """Camouflage patches of about 1/scale metres that cover `share` of the area; `soft` is the width of the sprayed edge."""
    f = fbm(s.P * scale * np.array(squash, np.float32) + seed * 13.7, 3)
    t = np.quantile(f[::97], 1 - share)
    w = max(soft, s.px) * scale * 0.55
    k = np.clip((f - t) / w + .5, 0, 1)
    s.lay(k * where, color, rough)
    return k


def tones(s, amount, rough=0.0, seed=1):
    t = s.per_panel(seed) - .5
    s.col *= (1 + 2 * amount * t)[:, None]
    s.rough += rough * 2 * (s.per_panel(seed + 40) - .5)


def fade(s, amount=0.08, scale=1.1):
    n = fbm(s.P * scale + 5, 3) - .5
    s.col *= (1 + 2 * amount * n)[:, None]


def rivets(s, dark=0.16, pitch=0.045, inset=0.021, where=1.0):
    d = s.rivets(pitch, inset) * where
    s.col *= (1 - dark * d)[:, None]
    s.rough += .12 * d


def grime(s, amount=0.2, flow=0.12):
    """Dirt that gathers along the joints and is drawn aft by the air."""
    near = np.exp(-s.D / 0.014)
    patch = step(.35, .7, fbm(s.P * 2.3 + 11, 3))
    s.lay(near * patch * amount, 0x24211d, .8)
    drawn = step(.55, .85, fbm(s.P * np.array([9, 9, .45], np.float32) + 3, 3))
    s.lay(drawn * flow, 0x2b2722, .8)


def seep(s, names, amount=0.35, seed=5):
    """Fluid that runs from joints on the underside and is blown back."""
    f = fbm(s.P * np.array([16, 16, .6], np.float32) + seed, 3)
    low = np.clip(-s.N[:, 1] + .35, 0, 1)
    s.lay(step(.66, .8, f) * low * amount * s.on(*names), 0x2a2018, .35)


def plume(s, names, z0, length, centre, w0, w1, strength, axis='y', color=SOOT, side=None, rough=.86):
    """A trail blown aft from z0; `centre` is its height (or distance from the middle for axis 'x') as a function of the distance behind z0."""
    t = (z0 - s.Z) / length
    q = s.Y if axis == 'y' else np.abs(s.X)
    w = w0 + (w1 - w0) * np.clip(t, 0, 1)
    k = np.exp(-((q - centre(z0 - s.Z)) / w) ** 2) * step(-.01, .05, t) * np.clip(1 - t, 0, 1) ** 1.1
    k *= .55 + .9 * fbm(np.stack([s.X * 14, s.Y * 14, s.Z * .7], 1) + 2, 3)
    if side is not None:
        k *= s.V == side
    s.lay(np.clip(k * strength, 0, .96) * s.on(*names), color, rough)


def chips(s, where, amount=0.5, scale=26, color=(.62, .63, .63)):
    f = fbm(s.P * scale + 9, 3)
    s.lay((f > 1 - .5 * amount * where) * (where > .02), color, .4, 1)


def wear(s, names, zone=0.16, amount=0.5, color=(.62, .63, .63)):
    """Paint worn off along leading edges: surfaces that face forward."""
    chips(s, np.clip((s.N[:, 2] - 1 + zone * 2.5) / (zone * 2.5), 0, 1) * s.on(*names), amount, color=color)


def boxes(s, view, items):
    """Rectangles (names, z0, z1, q0, q1, color, rough) seen from the side (y) or from above (|x|)."""
    for names, z0, z1, q0, q1, color, rough in items:
        q = s.Y if view == SIDE else np.abs(s.X)
        s.lay(s.edge(s.Z - z0) * s.edge(z1 - s.Z) * s.edge(q - q0) * s.edge(q1 - q) * s.on(*names) * ((s.V == view) if view != SIDE else 1), color, rough)


def metal_skin(s, tone=.09, lacquer=()):
    base(s, BARE, .3, 1)
    t, u = s.per_panel(1), s.per_panel(2)
    s.col *= (1 + tone * 2 * (t - .5))[:, None]
    s.col += (np.stack([u * .02, u * .008, -u * .02], 1))
    s.rough = .22 + .2 * s.per_panel(3) ** 1.5 + .1 * fbm(s.P * 3.1, 3)
    if lacquer:
        on = s.on(*lacquer)
        s.lay(on * 1.0, (.74, .75, .755), None, 1)
        s.rough = np.where(on, .46 + .08 * fbm(s.P * 2, 2), s.rough)
        s.col *= np.where(on, 1 + .06 * (t - .5), 1)[:, None]
    grain = noise(s.P * np.array([260, 260, 6], np.float32))
    s.col *= (1 + .035 * (grain - .5))[:, None]
    stain = step(.52, .8, fbm(s.P * 1.7 + 21, 4))
    s.lay(stain * .16, (.52, .51, .49), .55)


def p51d(s):
    metal_skin(s, lacquer=('wing',))
    f = s.on('fuselage')
    hot = np.exp(-((s.Y - .2) / .17) ** 2) * step(.95, 1.15, s.Z) * step(2.7, 2.5, s.Z) * f * (s.V == SIDE)
    s.lay(hot * .5, (.55, .5, .46), .42)
    red, olive = 0x8d1c1a, 0x3b3f2e
    s.lay(s.edge(s.Z - 2.62) * f, red, .42, 0)
    s.lay(s.edge(s.Y - (.27 + (2.62 - s.Z) * .062)) * s.edge(2.62 - s.Z) * s.edge(s.Z + .03) * f, olive, .8, 0)
    fin = s.on('fin')
    s.lay(s.edge(-5.85 - (s.Y + .17) * .027 - s.Z) * fin, red, .45, 0)
    ax = np.abs(s.X)
    s.lay(s.edge(ax - 3.0) * s.edge(3.38 - ax) * s.on('wing'), 0x1a1a1b, .55, 0)
    s.lay(s.edge(ax - .95) * s.edge(1.2 - ax) * s.on('tailplane'), 0x1a1a1b, .55, 0)
    s.lay(s.edge(ax - 0.0) * s.edge(.84 - ax) * s.edge(.55 - s.Z) * s.edge(s.Z + 1.45) * s.on('wing') * (s.V == TOP) * .55, 0x55574f, .8, 0)
    rivets(s, .2, where=np.where(s.on('wing') & (s.D > .03), .35, 1))
    plume(s, ('fuselage',), 2.5, 5.2, lambda d: .19 - .02 * d, .06, .2, 1.05)
    plume(s, ('wing',), .5, 1.6, lambda d: np.full_like(d, 2.36), .2, .3, .22, 'x', side=BOTTOM)
    plume(s, ('fuselage',), -3.2, 2.4, lambda d: -.38 + .1 * d, .1, .18, .4, color=0x2a221b, rough=.5)
    grime(s, .3, .1)
    seep(s, ('fuselage', 'scoop'), .5)
    wear(s, ('fuselage',), .08, .25)


def b29(s):
    metal_skin(s, .1)
    boot = lambda n, k: s.lay(np.clip((s.N[:, 2] - k) * 9, 0, 1) * s.on(n), 0x1a1a1b, .7, 0)
    boot('wing', .42), boot('tailplane', .42)
    ax = np.abs(s.X)
    s.lay(np.clip((.07 - ax) * 40, 0, 1) * (s.N[:, 2] > .05) * s.edge(s.Y - 1.75) * s.on('fin'), 0x1a1a1b, .7, 0)
    for x in (4.33, 9.49):
        s.lay(s.edge(.55 - np.abs(ax - x)) * s.on('wing') * (s.V == TOP) * step(2, -.5, s.Z) * .12, 0x1c1a18, .8)
    rivets(s, .24, .07, .03)
    for x, z in ((5.2, 1.1), (3.45, 1.3), (10.35, .6), (8.6, .8)):
        plume(s, ('wing',), z, 4.5, lambda d, x=x: x + .01 * d, .14, .35, .4, 'x')
    plume(s, ('inner',), 1.3, 4.6, lambda d: -.4 + .03 * d, .12, .26, .8)
    plume(s, ('outer',), .7, 3.6, lambda d: .03 + .03 * d, .12, .24, .8)
    for n, z in (('inner', 2.7), ('outer', 2.1)):
        s.lay(s.on(n) * step(z + .05, z - .3, s.Z) * step(.45, .7, fbm(s.P * np.array([7, 7, .5], np.float32), 3)) * .3, 0x2b2118, .4)
    grime(s, .34, .12)
    seep(s, ('fuselage', 'inner', 'outer'), .45)


def bf109k(s):
    g75, g83, g76 = 0x5c5e63, 0x3b4634, 0x8f9fa3
    base(s, g75, .6)
    zig = np.floor((s.Z * .55 + s.X * .33 + .35 * np.sign(np.sin(s.X * 1.9 + s.Z * .6))) * 1.15)
    cut = np.mod(zig, 2) > .5
    s.lay(np.where(cut, 1.0, 0), g83)
    side = s.edge((.3 + .12 * step(-.6, -2.2, s.Z) + .05 * np.sin(s.Z * 5) - s.Y) / 2.5) * s.on('fuselage') + s.on('fin') * 1.0
    s.lay(side, g76)
    m = step(.53, .6, fbm(s.P * 3.4 + 31, 3)) * side * step(-.3 + .1 * step(-2, -4.6, s.Z), .1 + .1 * step(-2, -4.6, s.Z), s.Y)
    s.lay(m * .75, g83)
    m = step(.55, .62, fbm(s.P * 3.1 + 77, 3)) * side * step(-.32, .05, s.Y)
    s.lay(m * .7, g75)
    under = np.maximum(s.on('wing', 'tailplane', 'radiator') * (s.V == BOTTOM), s.on('fuselage') * s.edge((-.22 - s.Y) / 3)) * 1.0
    s.lay(under, g76)
    s.lay(s.edge(s.Z - .95) * s.edge(-.18 - s.Y) * s.on('fuselage'), 0xc09a26, .5)
    s.lay(s.edge(-3.66 - s.Z) * s.edge(s.Z + 4.02) * s.on('fuselage'), 0xc09a26, .5)
    ax = np.abs(s.X)
    s.lay(s.edge(ax - .45) * s.edge(.95 - ax) * s.on('wing') * (s.V == TOP) * s.edge(.35 - s.Z) * s.edge(s.Z + 1.2) * .5, 0x2c2e2d, .85)
    tones(s, .05, .05), fade(s, .09), rivets(s, .15)
    plume(s, ('fuselage',), 1.6, 4.4, lambda d: -.16 + .02 * d, .06, .2, 1.1)
    plume(s, ('wing',), .3, 1.7, lambda d: np.full_like(d, .62), .16, .3, .6, 'x', side=TOP)
    grime(s, .4, .14), seep(s, ('fuselage', 'radiator', 'wing'), .5)
    wear(s, ('wing', 'fuselage', 'tailplane'), .1, .45)
    chips(s, s.on('wing') * (s.V == TOP) * step(1.0, .5, ax) * step(-.2, -.9, s.Z), .32)


def fw190a8(s):
    g74, g75, g76 = 0x474d4e, 0x686b70, 0x93a3a7
    base(s, g75, .6)
    cut = np.mod(np.floor((s.Z * .5 - s.X * .38 + .3 * np.sign(np.sin(s.X * 1.7 - s.Z * .8))) * 1.05), 2) > .5
    s.lay(np.where(cut, 1.0, 0), g74)
    f = s.on('fuselage')
    side = s.edge((.34 + .06 * np.sin(s.Z * 4) - s.Y) / 2.5) * f + s.on('fin') * 1.0
    s.lay(side, g76)
    for color, scale, seed, k in ((g74, 3.0, 31, .7), (g75, 2.6, 77, .75)):
        s.lay(step(.52, .6, fbm(s.P * scale + seed, 3)) * side * step(-.34, .1, s.Y) * k, color)
    s.lay(np.maximum(s.on('wing', 'tailplane') * (s.V == BOTTOM), f * s.edge((-.3 - s.Y) / 3)) * 1.0, g76)
    s.lay(s.edge(1.45 - s.Z) * s.edge(s.Z - .56) * s.edge(-.4 - s.Y) * f, 0xc09a26, .5)
    s.lay(step(-.5, .5, s.Z) * s.edge(.56 - s.Z) * step(.4, .22, s.Y) * step(-.4, -.1, s.Y) * f * (s.V == SIDE) * .6, 0x2b2a28, .8)
    ax = np.abs(s.X)
    s.lay(s.edge(ax - .6) * s.edge(1.1 - ax) * s.on('wing') * (s.V == TOP) * s.edge(.3 - s.Z) * s.edge(s.Z + 1.3) * .5, 0x2c2e2d, .85)
    tones(s, .05, .05), fade(s, .09), rivets(s, .15)
    plume(s, ('fuselage',), .3, 3.6, lambda d: .08 - .02 * d, .16, .3, .95)
    plume(s, ('wing',), .45, 2.4, lambda d: np.full_like(d, .62), .16, .32, .7, 'x', side=TOP)
    plume(s, ('wing',), .5, 1.2, lambda d: np.full_like(d, 2.45), .06, .12, .5, 'x')
    grime(s, .4, .14), seep(s, ('fuselage', 'wing'), .5)
    wear(s, ('wing', 'fuselage', 'tailplane'), .1, .4)
    chips(s, s.on('wing') * (s.V == TOP) * step(1.3, .7, ax) * step(-.2, -.9, s.Z), .32)


def la7(s):
    grey, dark, blue, red = 0x6c7d85, 0x434c51, 0x86a9bd, 0x98221e
    base(s, grey, .6)
    blotches(s, dark, .4, .44, 6, .05)
    f = s.on('fuselage')
    s.lay(np.maximum(s.on('wing', 'tailplane', 'scoop') * (s.V != TOP) * 1.0, f * s.edge((-.3 + .05 * np.sin(s.Z * 2.7) - s.Y) / 3)), blue)
    s.lay(s.on('scoop') * 1.0, blue)
    s.lay(s.edge(s.Z - 1.8) * f, red, .45)
    s.lay(s.on('fin') * s.edge(-5.16 - s.Z + .0 * s.Y) * 1.0, 0xd6d3c6, .6)
    ax = np.abs(s.X)
    tones(s, .03, .03), fade(s, .1, .9), rivets(s, .13, .05, where=np.where(f & (s.Z < -.3), 0, 1))
    plume(s, ('fuselage',), .78, 4.2, lambda d: .06 - .02 * d, .16, .3, 1.05)
    plume(s, ('wing',), .7, 2.6, lambda d: np.full_like(d, .62), .14, .3, .65, 'x', side=TOP)
    grime(s, .3, .14), seep(s, ('fuselage', 'scoop', 'wing'), .45)
    wear(s, ('wing', 'fuselage', 'tailplane'), .09, .3, color=(.55, .5, .4))
    chips(s, s.on('wing') * (s.V == TOP) * step(1.2, .65, ax) * step(-.1, -.8, s.Z), .3, color=(.55, .5, .4))


def il2m(s):
    green, dark, brown, blue = 0x56613c, 0x2d3329, 0x786a4c, 0x86a9bd
    base(s, green, .7)
    blotches(s, brown, .42, .36, 2, .05)
    blotches(s, dark, .42, .34, 5, .05)
    low = np.maximum(s.on('wing', 'tailplane') * (s.V == BOTTOM) * 1.0, np.maximum(s.on('fuselage') * s.edge(((-.3 + .06 * np.sin(s.Z * 3.1)) - s.Y) / 3), s.on('pod') * s.edge((-.78 - s.Y) / 3)))
    s.lay(low, blue)
    s.lay(s.edge(s.Z - 2.98) * s.on('fuselage'), 0x98221e, .5)
    s.lay(s.on('fin') * s.edge(s.Y - 1.45), 0xdad6c6, .6)
    ax = np.abs(s.X)
    tones(s, .05, .04), fade(s, .13, .9), rivets(s, .17, .05, where=np.where(s.on('fuselage') & (s.Z < -1.95), 0, 1))
    plume(s, ('fuselage',), 2.6, 5.4, lambda d: .25 - .03 * d, .07, .26, 1.15)
    plume(s, ('wing',), .9, 2.6, lambda d: np.full_like(d, .62), .2, .4, .55, 'x', side=TOP)
    plume(s, ('wing',), 1.0, 1.2, lambda d: np.full_like(d, 2.62), .14, .3, .7, 'x')
    grime(s, .45, .2), seep(s, ('fuselage', 'wing', 'pod'), .5)
    mud = step(.45, .75, fbm(s.P * 3.3 + 8, 4)) * step(-.35, -.95, s.Y)
    s.lay(mud * .6, 0x5a4b36, .95)
    wear(s, ('wing', 'fuselage', 'tailplane'), .12, .5)
    chips(s, s.on('wing') * (s.V == TOP) * step(1.3, .7, ax) * step(.3, -.6, s.Z), .4)


def splinter(s, color, seed, size=1.5):
    """Straight-edged camouflage fields, drawn from above and folded down the sides."""
    x, z = s.X + .35 * s.Y * np.sign(s.X + 1e-6), s.Z
    k = 0
    rng = np.random.default_rng(seed)
    for i in range(4):
        a = rng.uniform(.35, 1.2) * (1 if i % 2 else -1)
        d = (x * np.cos(a) + z * np.sin(a)) / size + rng.uniform(0, 4)
        k = k + np.floor(d * (.62 + .13 * i))
    s.lay((np.mod(k, 2) > .5) * 1.0, color)


def hs129(s):
    g71, g70, b65 = 0x47523d, 0x2f382f, 0x88a3ac
    base(s, g71, .64)
    splinter(s, g70, 4, 1.55)
    low = np.maximum(s.on('wing', 'tailplane') * (s.V == BOTTOM) * 1.0, np.maximum(s.on('fuselage') * s.edge((-.3 - s.Y) / 1.5), np.maximum(s.on('nacelle') * s.edge((-.42 - s.Y) / 1.5), s.on('pod') * 1.0)))
    s.lay(low, b65)
    ax = np.abs(s.X)
    s.lay(s.edge(-3.72 - s.Z) * s.edge(s.Z + 4.12) * s.on('fuselage'), 0xb8932a, .6)
    s.lay(s.edge(ax - 6.0) * s.on('wing') * (s.V == BOTTOM), 0xb8932a, .6)
    s.lay(s.edge(s.Z - 2.14) * s.on('nacelle'), 0xb8932a, .55)
    tones(s, .05, .05), fade(s, .11, .9), rivets(s, .15, .05)
    for side in (.27, -.27):
        plume(s, ('wing',), .75, 2.4, lambda d, side=side: np.full_like(d, 1.9 + side * 1.2), .12, .3, .7, 'x', side=TOP)
    plume(s, ('nacelle',), .95, 2.2, lambda d: -.16 - .06 * d, .12, .26, 1.0)
    plume(s, ('fuselage',), 1.95, 1.7, lambda d: .12 + 0 * d, .05, .13, .7)
    plume(s, ('fuselage',), 1.95, 1.5, lambda d: -.18 + 0 * d, .05, .13, .6)
    grime(s, .42, .17), seep(s, ('fuselage', 'nacelle', 'wing', 'pod'), .5)
    mud = step(.45, .75, fbm(s.P * 3.3 + 8, 4)) * step(-.4, -.95, s.Y)
    s.lay(mud * .5, 0x5a4b36, .95)
    wear(s, ('wing', 'fuselage', 'tailplane', 'nacelle'), .12, .5)
    chips(s, s.on('wing') * (s.V == TOP) * step(1.4, .8, ax) * step(.4, -.6, s.Z), .4)


def he177(s):
    g71, g70, grey = 0x47523d, 0x2f382f, 0x8fa0a3
    base(s, g71, .62)
    splinter(s, g70, 9, 3.1)
    f = fbm(s.P * np.array([1.15, 1.15, .95], np.float32) + 41, 2)
    line = np.exp(-((f - np.median(f[::97])) / .021) ** 2) + np.exp(-((f - np.quantile(f[::97], .22)) / .018) ** 2)
    s.lay(np.clip(line, 0, 1) * .62, 0x98a59d)
    low = np.maximum(s.on('wing', 'tailplane') * (s.V == BOTTOM) * 1.0, np.maximum(s.on('fuselage') * s.edge((-.42 + .55 * np.clip((-4 - s.Z) / 9, 0, 1) + .05 * np.sin(s.Z * 1.7) - s.Y) / 2.5), s.on('nacelle') * s.edge((-.04 - s.Y) / 2.5)))
    s.lay(low, grey)
    ax = np.abs(s.X)
    tones(s, .05, .05), fade(s, .09, .6), rivets(s, .16, .07, .03)
    for x in (2.85, 4.35):
        plume(s, ('wing',), 1.1, 4.2, lambda d, x=x: np.full_like(d, x), .2, .5, .8, 'x')
    plume(s, ('nacelle',), 1.4, 2.4, lambda d: .55 - .06 * d, .12, .3, 1.0)
    plume(s, ('nacelle',), 1.4, 2.4, lambda d: .09 - .03 * d, .12, .28, .9)
    grime(s, .38, .14), seep(s, ('fuselage', 'nacelle', 'wing'), .5)
    wear(s, ('wing', 'fuselage', 'tailplane', 'nacelle'), .08, .35)
    chips(s, s.on('wing') * (s.V == TOP) * step(2.6, 1.4, ax) * step(.8, -1, s.Z), .3)


def greys(s, top, mid, low, waist, soft=.05):
    base(s, top, .56)
    up = s.N[:, 1]
    body = s.on(*[n for n, k in zip(s.names, s.kinds) if k == 'body'])
    wave = .05 * np.sin(s.Z * 1.3) + .03 * np.sin(s.Z * 2.9 + 1)
    s.lay(np.where(body, step(soft, -soft, s.Y - waist - wave), 0), mid)
    s.lay(np.where(body, step(.02, -.3, up), (s.V == BOTTOM) * ~s.on(*[n for n, k in zip(s.names, s.kinds) if k == 'fin'])), low)


def touch_up(s, amount=.05, share=.12, seed=9):
    """Panels and patches resprayed in a slightly different grey."""
    r = s.per_panel(seed)
    s.lay((r < share) * amount * 4, (.36, .39, .41))
    s.lay((r > 1 - share) * amount * 3, (.62, .65, .67))
    p = step(.66, .7, fbm(s.P * 2.6 + 90, 2))
    s.lay(p * amount * 2.2, (.42, .45, .47))


def f16c(s):
    top, mid, low = 0x5a636a, 0x838d93, 0x9aa4a9
    greys(s, top, mid, low, .22)
    s.lay(s.on('fin') * 1.0, mid)
    s.lay(step(4.7, 5.4, s.Z) * s.on('fuselage') * step(-.1, .3, s.Y) * 1.0, mid)
    s.lay(s.edge(s.Z - 6.18) * s.on('fuselage'), 0x6c757b, .5)
    ax = np.abs(s.X)
    s.lay(s.edge(s.Z - 5.45) * s.edge(6.18 - s.Z) * s.edge(.2 + (6.18 - s.Z) * .08 - ax) * s.edge(s.Y - .3) * s.on('fuselage'), 0x3f464b, .75)
    tones(s, .035, .05), touch_up(s, .035), fade(s, .05, .8), rivets(s, .1, .05)
    s.lay(np.clip((s.N[:, 2] - .55) * 6, 0, 1) * s.on('wing', 'tailplane', 'fin') * .5, 0x4b5257, .5)
    plume(s, ('fuselage', 'glove'), 3.2, 2.4, lambda d: .36 + 0 * d, .06, .16, .5)
    s.lay(step(-4.69, -4.75, s.Z) * s.on('fuselage') * .45, 0x3d3a36, .5, .5)
    grime(s, .3, .12), seep(s, ('fuselage', 'intake', 'wing'), .4)
    glow = 0xa9b184
    s.lay(s.on('fin') * s.edge(s.Y - 2.98) * s.edge(3.13 - s.Y), 0x2f4c74, .45)
    boxes(s, SIDE, [(('fuselage',), 5.7, 6.2, .02, .08, glow, .4), (('shelf',), -3.3, -2.7, .0, .06, glow, .4)])


def su27(s):
    light, blue, deep, low = 0x9fb4bf, 0x6f8b9d, 0x5b7282, 0xa6bcc8
    base(s, light, .55)
    blotches(s, blue, .2, .38, 3, .05)
    blotches(s, deep, .2, .24, 8, .05)
    up = s.N[:, 1]
    body = s.on('fuselage', 'glove', 'nacelle', 'boom', 'chine')
    s.lay(np.where(body, step(-.12, -.4, up), s.on('wing', 'tailplane') * (s.V == BOTTOM)), low)
    f = s.on('fuselage')
    s.lay(s.edge(s.Z - 9.85) * f, 0xc9cfcd, .45)
    s.lay(s.edge(-8.0 - s.Z) * f, 0xb9c0be, .5)
    s.lay(s.on('fin') * s.edge(s.Y - 2.75), 0xb9c0be, .5)
    s.lay(s.edge(s.Z - 8.7) * s.edge(9.85 - s.Z) * s.edge(.26 - np.abs(s.X)) * s.edge(s.Y - .3) * f, 0x465760, .75)
    hot = s.on('nacelle') * step(-3.3, -4.0, s.Z) * step(-.2, .5, -up)
    heat = fbm(s.P * np.array([5, 5, 1.6], np.float32), 3)
    s.lay(np.clip(hot, 0, 1), np.stack([.48 + .12 * heat, .45 + .1 * heat, .42 + .1 * heat], 1), .38, 1)
    tones(s, .04, .05), fade(s, .07, .7), rivets(s, .11, .055)
    s.lay(s.on('nacelle') * step(-4.6, -5.8, s.Z) * .5, 0x2d2926, .5, 1)
    plume(s, ('fuselage', 'glove'), 6.1, 1.8, lambda d: .32 + 0 * d, .06, .14, .55)
    grime(s, .34, .15), seep(s, ('fuselage', 'nacelle', 'glove'), .5)


def a10c(s):
    top, low = 0x737e86, 0x949da2
    greys(s, top, top, low, -.2)
    s.lay(s.on('fuselage') * step(-.05, -.2, s.Y - .02 * np.sin(s.Z)), low)
    ax = np.abs(s.X)
    s.lay(s.edge(s.Z - 5.42) * s.edge(7.28 - s.Z) * s.edge(.2 + (7.28 - s.Z) * .08 - ax) * s.edge(s.Y + .12 - np.clip(6.9 - s.Z, 0, 1) * .25) * s.on('fuselage'), 0x3f464b, .8)
    s.lay(s.on('fuselage') * (s.V == BOTTOM) * s.polygon(s.Z, ax, [[5.6, -.1], [5.6, .2], [5.2, .36], [4.2, .4], [3.4, .3], [3, -.1]]) * .8, 0x4a5257)
    s.lay(np.clip((s.N[:, 2] - .5) * 6, 0, 1) * s.on('wing', 'tailplane', 'fin') * .45, 0x565d61)
    tones(s, .045, .05), touch_up(s, .05), fade(s, .08, .8), rivets(s, .15, .05)
    boxes(s, TOP, [(('wing',), -1.35, .1, .7, .74, 0x3f464b, .7), (('wing',), -1.35, .1, 2.3, 2.34, 0x3f464b, .7), (('wing',), -1.4, -1.35, .7, 2.34, 0x3f464b, .7)])
    plume(s, ('fuselage',), 7.4, 3.2, lambda d: -.72 + .02 * d, .1, .26, .9)
    plume(s, ('fuselage',), 7.4, 3.0, lambda d: .03 + 0 * d, .18, .32, .9, 'x', side=BOTTOM)
    s.lay(s.on('nacelle') * step(-4.6, -5.1, s.Z) * .5, 0x3a3632, .5, .6)
    grime(s, .4, .17), seep(s, ('fuselage', 'nacelle', 'wing', 'pod'), .5)
    boxes(s, SIDE, [(('fin',), -6.78, -6.7, -.1, 1.1, 0xa9b184, .4), (('fuselage',), 3.8, 4.14, -.46, -.39, 0xa9b184, .4)])


def ah64d(s):
    drab = 0x484c3f
    base(s, drab, .78)
    ax = np.abs(s.X)
    f = s.on('fuselage')
    s.lay(s.edge(s.Z - 3.84) * s.edge(s.Y - .12) * f, 0x25282a, .85)
    tones(s, .05, .05), touch_up(s, .035), fade(s, .1, .9), rivets(s, .2, .05)
    s.lay(np.clip((s.N[:, 2] - .55) * 5, 0, 1) * s.on('wing', 'tailplane', 'fin', 'bay') * .4, 0x5c5a4c, .85)
    boxes(s, TOP, [(('wing',), -.62, .3, .62, .66, 0x23261f, .7), (('wing',), -.62, .3, 1.36, 1.4, 0x23261f, .7)])
    s.lay(s.on('bay') * s.edge(s.N[:, 1] - .7) * s.edge(1.9 - s.Z) * s.edge(s.Z + .4) * .75, 0x262823, .95)
    plume(s, ('fuselage',), -2.5, 4.2, lambda d: .16 - .11 * d, .24, .42, .85)
    s.lay(s.on('nacelle') * step(-2.0, -2.46, s.Z) * .55, 0x2a2622, .6, .2)
    plume(s, ('fuselage',), 3.3, 1.6, lambda d: 0 * d, .14, .3, .7, 'x', side=BOTTOM)
    s.lay(s.on('fin') * step(.5, 0, np.abs(s.Y - 1.17)) * .25, SOOT, .7)
    dust = step(.4, .75, fbm(s.P * 2.7 + 8, 4)) * step(-.35, -1.0, s.Y)
    s.lay(dust * .4, 0x776a52, .95)
    grime(s, .45, .2), seep(s, ('fuselage', 'nacelle', 'bay'), .5)
    wear(s, ('wing', 'fuselage', 'nacelle', 'bay'), .06, .3)


def ka52(s):
    base(s, 0x3c423e, .74)
    ax = np.abs(s.X)
    f = s.on('fuselage')
    s.lay(s.edge(s.Z - 4.42) * f * .6, 0x3b4642, .7)
    s.lay(s.edge(s.Z - 3.72) * s.edge(4.42 - s.Z) * s.edge(.42 - ax) * s.edge(s.Y - .0) * f, 0x232627, .85)
    tones(s, .045, .05), touch_up(s, .03), fade(s, .09, .85), rivets(s, .2, .05)
    s.lay(np.clip((s.N[:, 2] - .55) * 5, 0, 1) * s.on('wing', 'tailplane', 'fin', 'tip') * .4, 0x5a5c52, .8)
    boxes(s, TOP, [(('wing',), -.75, .1, 1.62, 1.66, 0x1f2221, .7), (('wing',), -.75, .1, 2.36, 2.4, 0x1f2221, .7)])
    s.lay(s.on('nacelle') * step(-.8, -1.4, s.Z) * .6, 0x262320, .6, .2)
    plume(s, ('fuselage',), -1.2, 5.2, lambda d: .5 - .05 * d, .22, .44, .9)
    plume(s, ('fuselage',), -.3, 2.4, lambda d: 0 * d, .2, .4, .6, 'x', side=BOTTOM)
    dust = step(.4, .75, fbm(s.P * 2.7 + 8, 4)) * step(-.3, -.95, s.Y)
    s.lay(dust * .4, 0x776a52, .95)
    grime(s, .45, .2), seep(s, ('fuselage', 'nacelle'), .5)
    wear(s, ('wing', 'fuselage', 'nacelle', 'tip'), .06, .3)


def su25(s):
    green, light, brown, blue = 0x47553a, 0x7c8557, 0x86704a, 0x8bb0c4
    base(s, light, .64)
    blotches(s, brown, .33, .36, 4, .012)
    blotches(s, green, .33, .38, 9, .012)
    up = s.N[:, 1]
    body, f = s.on('fuselage', 'nacelle', 'tip', 'belly'), s.on('fuselage')
    line = np.interp(s.Z, [-6.6, -3.3, -1, 2.5, 7], [.93, .1, -.16, -.24, -.24]) + .035 * np.sin(s.Z * 2.7) + .02 * np.sin(s.Z * 6.1)
    low = np.where(s.on('fuselage', 'nacelle'), s.edge(line - s.Y), 0)
    s.lay(np.where(body, np.maximum(s.edge((-.62 - up) / 8), low), s.on('wing', 'tailplane') * (s.V == BOTTOM)), blue)
    s.lay(s.edge(s.Z - 5.3) * s.edge(6.45 - s.Z) * s.edge(.22 - np.abs(s.X)) * s.edge(s.Y - .1) * f, 0x3e4639, .8)
    s.lay(s.on('fin') * s.edge(s.Y - 3.23), 0x5d6a58, .55)
    s.lay(s.on('nacelle') * s.edge(-3.27 - s.Z), (.5, .47, .43), .4, 1)
    tones(s, .05, .04), fade(s, .1, .8), rivets(s, .16, .05)
    plume(s, ('fuselage',), 6.5, 3.0, lambda d: -.38 + .01 * d, .12, .3, .5)
    s.lay(s.on('nacelle') * step(-2.7, -3.4, s.Z) * .5, 0x2d2926, .6)
    plume(s, ('fuselage',), -3.3, 3.2, lambda d: .2 + .16 * d, .2, .4, .5)
    grime(s, .42, .18), seep(s, ('fuselage', 'nacelle', 'wing'), .5)
    wear(s, ('wing', 'fuselage', 'tailplane', 'nacelle'), .08, .3)


def b2(s):
    base(s, 0x2a3036, .7)
    tones(s, .03, .06), fade(s, .05, .35)
    ax = np.abs(s.X)
    front, w = 9.9 - .7 * ax - s.Z, s.on('wing')
    s.lay(w * s.edge(.85 - front), 0x343a3f, .72)
    s.lay(w * s.edge(front - .85) * s.edge(.95 - front) * .5, 0x3c4347, .6)
    top = w * (s.V == TOP)
    deck = top * s.polygon(ax, s.Z, [[2.5, -5], [3.75, -4.16], [3.95, -4.16], [5.2, -5], [5.2, -8.4], [3.95, -7.5], [2.5, -8.5]])
    heat = fbm(s.P * np.array([5, 4, .6], np.float32), 3)
    bands = .5 + .5 * np.sin(ax * 7.5)
    s.lay(deck * .95, np.stack([.05 + .08 * bands + .03 * heat, .04 + .055 * bands + .025 * heat, .032 + .028 * bands + .02 * heat], 1), .7, .15)
    s.lay(deck * step(-6.2, -4.3, s.Z) * .7, 0x15130f, .7)
    line = lambda pts, wide: s.polygon(ax, s.Z, pts) - s.polygon(ax, s.Z, inset(pts, wide))
    pale = 0x8b9396
    for pts in ([[5.5, 3.3], [7.0, 2.4], [9.4, .55], [9.1, .3], [6.9, 1.95], [5.5, 2.75]], [[7.3, 1.1], [7.6, 1.1], [7.6, -2.2], [7.0, -3.3], [6.7, -3.2], [7.3, -2.1]], [[5.4, 1.2], [6.9, 1.2], [6.9, .9], [5.4, .9]], [[6.6, -7], [13.42, -2.3], [22, -8.3], [22, -8.6], [13.42, -2.65], [6.6, -7.35]]):
        s.lay(top * np.clip(line(pts, .045), 0, 1) * .5, pale, .7)
    for pts in ([[0, 9.15], [.48, 8.68], [0, 8.46]], [[.74, 8.4], [1.44, 7.95], [1.56, 8.15], [.88, 8.58]]):
        s.lay(top * s.polygon(ax, s.Z, pts) * .8, 0x8f8a78, .6)
    grime(s, .3, .08), seep(s, ('wing',), .4)


def inset(pts, d):
    """The polygon drawn in by d on every side."""
    p = np.array(pts, float)
    turn = np.sign(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]))
    e = np.roll(p, -1, 0) - p
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    n = np.stack([-e[:, 1], e[:, 0]], 1) * turn
    m = n + np.roll(n, 1, 0)
    return (p + m * d * 2 / np.sum(m * m, 1, keepdims=True)).tolist()


def tu160(s):
    white, grey, metal = 0xe2e3df, 0xcfd2cf, 0x8f8b85
    base(s, white, .42)
    f, nac, jacket = s.on('fuselage'), s.on('nacelle'), s.on('jacket')
    s.lay(s.edge(s.Z - 25.2) * f, 0xd3d1c8, .5)
    s.lay(np.maximum(s.on('glove', 'wing', 'tailplane') * (s.V == BOTTOM), np.where(f | nac, step(-.55, -.9, s.N[:, 1]), 0)) * .5, grey, .5)
    tones(s, .022, .05), touch_up(s, .018), fade(s, .035, .45), rivets(s, .07, .11, .05)
    s.lay(np.clip((s.N[:, 2] - .5) * 5, 0, 1) * s.on('wing', 'glove', 'tailplane', 'fin') * .3, 0xa9aca9, .4)
    ax = np.abs(s.X)
    d = np.maximum(24.5 - s.Z, 1e-3)
    u = (s.Y / d + .005) / .1975 * 5
    wedge = f * (s.V == SIDE) * s.edge(s.Z - np.where(u < 3, 18.7, 17.85))
    for i, col in enumerate((0x2f7fc4, 0xd99a3c, 0x2f7fc4, 0xd99a3c, 0x2f7fc4)):
        s.lay(wedge * s.edge((u - i) * .0395 * d) * s.edge((i + 1 - u) * .0395 * d), col, .45)
    heat = fbm(s.P * np.array([4, 4, 1.4], np.float32), 3)
    warm = np.stack([.5 + .12 * heat, .48 + .11 * heat, .45 + .1 * heat], 1)
    s.lay(np.clip(jacket * 1.0 + nac * s.edge(-8.1 - s.Z), 0, 1), warm, .38, 1)
    s.lay(jacket * step(-9.0, -9.6, s.Z) * .3, 0x2d2926, .5, 1)
    s.lay(s.on('wing') * s.edge(9.62 - ax) * s.edge(s.Z - (.85 - .4 * (ax - 8.9))), 0xa08a5c, .35, .8)
    s.lay(s.on('glove') * s.edge(ax - 8.55) * .35, metal, .35, .6)
    s.lay(f * step(-10, -15, s.Z) * step(.4, -.3, s.Y) * .16, 0x4a453d, .6)
    s.lay(s.on('fin') * s.edge(s.Y - 8.35), 0xc4c6c2, .5)
    plume(s, ('nacelle',), 1.0, 5, lambda d: -1.35 + 0 * d, .35, .5, .22)
    grime(s, .22, .05), seep(s, ('fuselage', 'nacelle', 'glove'), .14)


SCHEMES = {f.__name__: f for f in (p51d, b29, bf109k, fw190a8, la7, il2m, hs129, he177, f16c, su27, a10c, ah64d, ka52, su25, b2, tu160)}
SIGNED = dict(bf109k=('fuselage', 'wing', 'tailplane'), fw190a8=('fuselage', 'wing', 'tailplane'), la7=('fuselage', 'wing', 'tailplane'), il2m=('fuselage', 'wing', 'tailplane', 'tunnel'), hs129=('fuselage', 'hood', 'wing', 'tailplane'), he177=('fuselage', 'wing', 'tailplane'), f16c=(), su27=('fuselage', 'glove', 'wing'), a10c=('fuselage',), ah64d=(), ka52=(), su25=('fuselage', 'spine', 'wing', 'tailplane'), p51d=(), b29=(), b2=(), tu160=())
SHEEN = dict(p51d=1.0, b29=1.0)
