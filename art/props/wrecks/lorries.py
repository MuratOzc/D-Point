"""Burnt-out lorry, made from the canvas lorry in art/props/civil: v2 on its bare rims, bed and canvas gone, hoops bent; v2x after a tank.
-- <out folder> look|bake|flat      flat takes pictures of v2x, bake also exports, `join` only that (writes art/props/_raw/lorry.wrecks.glb and the sheet c; civil/lorry.py puts the kind together)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cars import *  # noqa: F403,E402
from cars import FALLEN, after, clear, export, geo_of, group, part_off, pieces, rims, springs  # noqa: E402
import auto as A  # noqa: E402
import lorry  # noqa: E402


def rim_of(places, twin):
    """The steel of a lorry wheel without its tyres."""
    m, old = L.Model('m'), set(bpy.data.objects)
    p = A.truck_wheel(m, [L.T()], .475, .185, .262, 0x6e6a58, twin=twin, nuts=8 if twin else 6, mirror=False)
    g = geo_of(p.high[-2][0])
    clear(old)
    return g, [T(x, s * y, .475) @ (R('Z', 180) if s < 0 else Matrix()) for x, y in places for s in (1, -1)]


def planks(seed, sag):
    """What the fire left of the floor: charred boards, some fallen through."""
    g, out = rng(seed), Geo()
    for i, y in enumerate(np.linspace(-.95, .95, 11)):
        l = g.uniform(.35, 1.5)
        x = g.choice([.15 - l, -3.1, g.uniform(-2.6, -.9)])
        b = sheet([(0, -.065), (l, -.065), (l, .065), (0, .065)], .035, step=.10, torn={1: .16, 3: .16}, seed=seed + i)
        fall = i % 4 == 2
        b = b.at(T(x, y, .27 if fall else 1.13), R('Z', g.uniform(-5, 5) + 20 * fall), R('Y', g.uniform(-2, 2)))
        out = out + (b if fall else b.map(sag))
    return out


def burnt_lorry():
    cab, _ = pieces(lorry.cab)
    under, _ = pieces(lorry.chassis)
    H = T(0, 0, -.20) @ R('X', 1.8) @ R('Y', .8)

    def soft(p):
        roof = np.clip((p[:, 2] - 1.5) / .6, 0, 1)
        z = p[:, 2] - .22 * roof ** 1.5 * np.exp(-((p[:, 0] - .95) / .45) ** 2 - ((p[:, 1] + .15) / .6) ** 2)
        return np.c_[p[:, 0], p[:, 1] - .05 * roof * np.sign(p[:, 1]), z] + .022 * np.c_[np.zeros(len(p)), noise(p, .5, 5), noise(p, .55, 6)]

    door = lambda c, e: abs(c.y) > .45 and .50 - e < c.x < 1.56 + e and .84 - e < c.z < 2.05 + e
    hood = lambda c, e: 1.74 - e < c.x < 2.80 + e and c.z > 1.16 - e and abs(c.y) < .60 + e
    dcut = [((.50, 0, 0), (1, 0, 0)), ((1.56, 0, 0), (1, 0, 0)), ((0, 0, .84), (0, 0, 1)), ((0, 0, 2.05), (0, 0, 1))]
    hcut = [((1.74, 0, 0), (1, 0, 0)), ((2.80, 0, 0), (1, 0, 0)), ((0, 0, 1.16), (0, 0, 1))]
    leaf, lid, rest = [Geo(), Geo(), Geo()], [Geo(), Geo(), Geo()], []
    for role, keep, g in cab:
        if role == 'shell':
            g, a = part_off(g, dcut, door if keep else lambda c, e: door(c, e + .15))
            if keep:
                leaf[keep] = leaf[keep] + part_off(a, [], lambda c, e: c.y > 0)[1]
                g, b = part_off(g, hcut, hood)
                lid[keep] = lid[keep] + b
        rest.append((role, keep, g))
    skin, lining, fit, frame = group(rest, soft)
    sag = lambda p: p - np.c_[np.zeros((len(p), 2)), .11 * np.exp(-((p[:, 0] + 1.2) / .8) ** 2)]
    rails = total([box(-1.47, s * 1.08, 1.09, 3.34, .05, .08) for s in (1, -1)] + [box(x, 0, 1.06, .07, 2.12, .07) for x in (-3.1, -2.4, -1.65, -.85, .13)] + [box(-1.47, s * .42, .92, 3.34, .07, .12) for s in (1, -1)])
    straps = total([box(x, s * 1.115, 1.22 if s > 0 else 1.0, .05, .012, .42).at(T(x, s * 1.1, 1.1), R('X', a * s), T(-x, -s * 1.1, -1.1)) for x, s, a in ((-2.85, 1, 12), (-1.93, 1, 38), (-1.0, 1, 6), (-2.85, -1, 30), (-1.0, -1, 160), (-.08, -1, 14))])
    half = [(1.10, 1.08)] + lorry.HOOP[1:]
    arc = [(0, -y, z) for y, z in half] + [(0, y, z) for y, z in half[-2::-1]]
    hoop = pipe(arc if Q.low else curve(arc, .08), .021, 4 if Q.low else 9)
    hoop = hoop.map(lambda p: p + np.c_[.07 * noise(np.c_[np.zeros(len(p)), p[:, 1:]], .9, 4), np.zeros(len(p)), -.10 * np.exp(-((p[:, 1] - .2) / .5) ** 2) * (p[:, 2] > 2.3)])
    bend = lambda x, a, r=0: H @ T(x, 0, 1.12) @ R('Y', a) @ R('X', r) @ T(0, 0, -1.12)
    engine = box(2.22, 0, .92, .86, .36, .42, .85) + box(2.22, 0, 1.17, .74, .22, .12) + pipe([(1.85, .20, 1.05), (2.55, .20, 1.05), (2.6, .26, .7)], .035, 7) + pipe([(2.66, 0, 1.0), (2.72, 0, 1.0)], .17, 12) + box(2.35, -.22, 1.0, .16, .12, .18)
    if not Q.low:
        engine = engine + bolts([(1.92 + .1 * i, s * .08, 1.235) for i in range(7) for s in (1, -1)], (0, 0, 1), .014) + total([lathe([(0, -.04), (.018, -.04), (.018, .05), (0, .05)], 8).at(T(1.98 + .17 * i, 0, 1.26)) for i in range(4)])
    board = sheet([(-1.15, 1.10), (.16, 1.10), (.16, 1.55), (-.62, 1.50), (-1.15, 1.24)], .03, step=.10, torn={2: .16, 3: .10}, seed=8).at(T(0, 1.10, 0), R('X', 90))
    doors = [H @ T(.50, .90, 0) @ R('Z', 66) @ R('X', -4) @ T(-.50, -.90, -.05), T(-.55, -1.30, .07) @ R('Z', 24) @ R('X', 84) @ T(-1.03, -.90, -1.45)]
    off, sprung = T(.35, 2.38, -1.10) @ R('Z', -17) @ R('X', -7) @ T(-2.0, -.5, -.02), lambda p: p + np.c_[np.zeros((len(p), 2)), .10 * (p[:, 0] - 2.27) ** 2]
    parts = [
        Part('skin', skin, (1450, 360, 72), H, flat=0, wound=True), Part('lining', lining, (700, 150, 18), H, dens=.35, soot=.5, wound=True, under=('skin', L.tuck)),
        Part('fit', fit, (260, 30, 0), H, dens=.8, wound=True), Part('fittings', frame, (300, 40, 0), H, dens=.5, soot=.2, wound=True),
        Part('under', total([g for _, _, g in under]).map(lambda p: p), (420, 90, 12), H, dens=.4, soot=.35, wound=True), Part('rails', rails.map(sag), (108, 72, 24), H, dens=.7), Part('straps', straps, (72, 0, 0), H, dens=.8),
        Part('hoop', hoop, (90, 30, 8), [bend(.12, 4), bend(-.72, -7, 2), bend(-1.55, 17, -3), bend(-2.38, -5), bend(-3.10, -13, 3)], dens=.9), Part('plank', planks(3, sag), (170, 40, 8), H, dens=.8, soot=.95), Part('board', board, (40, 12, 4), H, dens=.9, soot=.8),
        Part('engine', engine, (150, 30, 0), H, dens=.8, soot=.3), Part('door', leaf[2], (80, 28, 8), doors, wound=True), Part('doorin', leaf[1], (70, 22, 4), doors, dens=.5, soot=.3, wound=True, under=('door', L.tuck)),
        Part('hood', lid[2].map(sprung), (70, 24, 6), off, wound=True), Part('hoodin', lid[1].map(sprung), (60, 18, 4), off, dens=.5, soot=.4, wound=True, under=('hood', L.tuck)), Part('seat', springs(1.30, .46, .50, 3), (190, 0, 0), H @ T(.76, 0, 1.12), dens=.6),
        Part('scrap', total([sheet(star(0, 0, .18, 90 + i, 9, .11, .4), .006, step=.1, seed=90 + i).at(T(x, y, .025), R('Z', i * 67), R('X', 8)) for i, (x, y) in enumerate([(2.6, 1.15), (.9, -1.45), (-2.2, 1.35), (-3.3, -.5), (-1.3, .2)])]), (50, 10, 0), dens=.7),
    ]
    for name, (g, at) in (('rimf', rim_of([(2.10, .845)], 0)), ('rimr', rim_of([(-1.45, .945), (-1.45, .72)], .225))):
        parts.append(Part(name, g, (96, 28, 8), [T(q.translation.x, q.translation.y, .275) @ q.to_3x3().to_4x4() for q in at], dens=1.2, soot=.1))
    vents = [(1.0, 0, 1.9, .8, .7, .9), (1.0, .85, 1.7, .4, .5, 1.0), (1.0, -.85, 1.7, .45, .5, 1.0), (2.25, 0, 1.2, .55, .8, 1.0), (2.1, .8, .5, .4, .7, .8), (2.1, -.8, .5, .4, .7, .8), (-1.5, .9, .5, .5, .8, .9), (-1.5, -.9, .5, .5, .8, .9), (-1.5, 0, 1.1, 1.2, .7, .7)]
    return Wreck('v2', parts, vents, ash=.75, seed=71, cage=.06)


def lorry_flat(h):
    cab = [(0.45, 0.03, 0), (1.15, 0.22, 0.14), (1.62, 0.33, 0.03), (2.25, 0.50, 0)]
    bed = [(0.2, 0.02, 0), (0.9, 0.17, 0), (1.14, 0.31, 0), (1.5, 0.35, 0)]
    seams = [(1.72, 0, 7, 0.20), (0.95, 0, -15, -0.26), (0, 0.15, 84, -0.30)]
    h.fold('under rails', bed, [(-1.3, 0, 12, -0.10), (-2.4, 0, -10, 0.10)])
    h.fold('plank', bed, [(-1.3, 0, 12, -0.10)])
    h.fold('lining', cab, seams, 0.72, most=420)
    h.fold('skin', cab, seams, angle=16, most=1400)
    h.lay('engine', 2.25, -0.12, 8, 5, -7, top=0.58, angle=35)
    h.lay('hood', 2.75, 1.35, 24, 3, 6, low=-0.05, flat=0.6, angle=24)
    h.lay('door', 0.75, 1.62, 12, 2, 5, low=-0.05, turn=FALLEN, angle=24)
    h.lay('door', 0.15, -1.62, 160, 2, -4, low=-0.05, i=1, turn=FALLEN, angle=24)
    h.lay('hoop', -1.2, 0.15, 8, 3, -4, turn=R('Y', 90), low=0.27, angle=50)
    h.lay('hoop', -3.45, -0.35, 196, 3, 3, i=1, turn=R('Y', 90), angle=50)
    rims(h, [(3.15, -0.95, 6, 8), (1.75, -1.55, -7, 6), (-1.4, 1.55, 5, -8), (-2.2, -1.55, 7, 5), (-3.35, 0.95, -8, 6), (-0.75, -1.45, 4, 44)])


def main():
    out, what = Path(k.argv()[0]), k.argv()[1]
    k.reset()
    plans = {2: (burnt_lorry, lorry_flat)}
    if what == 'flat':
        drafts(out, {'c': 'all'}, lambda: after(out, 'lorry', plans))
        return
    if what == 'look':
        draft(make(burnt_lorry), out / 'draft_v2', views=((38, 14), (-48, 14), (160, 24)), samples=24)
        return
    if what == 'bake':
        finish([make(burnt_lorry)], out, 'all')
        save(out)
        k.reset()
    export(out, 'lorry', plans)


if __name__ == '__main__':
    main()
