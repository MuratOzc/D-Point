"""Burnt-out cars, made from the bodies in art/props/civil: v4 saloon on its bare rims with a door hanging open and the bonnet gone, v5 delivery van on its side; v4x and v5x after a tank.
-- <out folder> look|bake|flat      flat takes pictures of v4x and v5x, bake also exports, `join` only that (writes art/props/_raw/car.wrecks.glb and the sheet c; civil/car.py puts the kind together)"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / 'civil')]
import car  # noqa: E402
from flat import *  # noqa: F403,E402


def geo_of(ob):
    return Geo(coords(ob.data), [tuple(p.vertices) for p in ob.data.polygons])


def pieces(build):
    """What a fire leaves of a vehicle: (role, last level, geometry) of every part, copies and mirrored halves written out; wheels as (bare rim, places). Fine or light as `Q.low` says."""
    m, old = L.Model('m'), set(bpy.data.objects)
    build(m)
    body, wheels = [], []
    for p in m.parts:
        if p.role in ('glass', 'soft'):
            continue
        if p.round:
            wheels.append((geo_of(p.high[1][0]), [T(*q.translation) @ (R('Z', 180) if q.translation.y < 0 else Matrix()) for q in p.at]))
        else:
            g = geo_of(p.low) if Q.low and p.low else total([geo_of(o) for o, _ in (p.high[:1] if Q.low else p.high)])
            body.append((p.role, p.keep, total([g.at(q) for q in p.at])))
    clear(old)
    return body, wheels


def clear(old):
    """Removes every object that came after `old`, also the smooth bodies civil's library takes its normals from."""
    for o in set(bpy.data.objects) - old:
        bpy.data.objects.remove(o)


def part_off(g, cuts, inside):
    """Cuts the faces whose middle is `inside` a little wider box along planes, and splits them off: (rest, piece)."""
    bm = bmesh.new()
    vs = [bm.verts.new(q) for q in g.v]
    for f in g.f:
        if len(set(f)) > 2 and not bm.faces.get([vs[i] for i in f]):
            bm.faces.new([vs[i] for i in f])
    for co, no in cuts:
        fs = [f for f in bm.faces if inside(f.calc_center_median(), 0.35)]
        bmesh.ops.bisect_plane(bm, geom=fs + list({e for f in fs for e in f.edges} | {v for f in fs for v in f.verts}), plane_co=co, plane_no=no, dist=1e-5)
    bm.verts.index_update()
    v = np.array([q.co[:] for q in bm.verts])
    take = [inside(f.calc_center_median(), 0.0) for f in bm.faces]
    fs = [tuple(q.index for q in f.verts) for f in bm.faces]
    bm.free()

    def pick(want):
        chosen = [f for f, t in zip(fs, take) if t == want]
        used = sorted({i for f in chosen for i in f})
        at = {j: i for i, j in enumerate(used)}
        return Geo(v[used], [tuple(at[i] for i in f) for f in chosen])
    return pick(False), pick(True)


def springs(w, d, back, seed):
    """Seat after a fire: frame and coils."""
    g = rng(seed)
    rim = [(-d / 2, -w / 2, 0), (d / 2, -w / 2, 0), (d / 2, w / 2, 0), (-d / 2, w / 2, 0), (-d / 2, -w / 2, 0)]
    up = [(-d / 2, -w / 2, 0), (-d / 2 - 0.12, -w / 2, back), (-d / 2 - 0.12, w / 2, back), (-d / 2, w / 2, 0)]
    out = pipe(rim, 0.013, 5) + pipe(up, 0.013, 5)
    for i in range(4):
        for j in range(3):
            c = (d * ((j + 0.5) / 3 - 0.5), w * ((i + 0.5) / 4 - 0.5))
            if Q.low:
                out = out + box(*c, 0.05, 0.07, 0.07, 0.10) if j == 1 else out
            else:
                out = out + pipe([(c[0] + 0.035 * math.cos(a), c[1] + 0.035 * math.sin(a), 0.10 * a / 16 + g.uniform(0, 0.01)) for a in np.linspace(0, 16, 26)], 0.005, 4)
    if not Q.low:
        out = out + total([pipe([(-d / 2 - 0.12 * t, -w / 2, back * t), (-d / 2 - 0.12 * t + 0.02, 0, back * t), (-d / 2 - 0.12 * t, w / 2, back * t)], 0.005, 4) for t in (0.3, 0.55, 0.8)])
    return out


def group(body, soft):
    """Big sheet metal, small fittings and chassis as three parts' worth of geometry, after `soft` has bent them."""
    skin = total([g for r, keep, g in body if r == 'shell' and keep == 2])
    lining = total([g for r, keep, g in body if r == 'shell' and keep == 1])
    fit = total([g for r, keep, g in body if r == 'shell' and keep == 0])
    frame = total([g for r, keep, g in body if r == 'rigid'])
    return skin.map(soft), lining.map(soft).soot(0.55), fit.map(soft), frame.map(lambda p: p)


def saloon():
    body, wheels = pieces(car.small_saloon)
    H = T(0, 0, -0.125) @ R('X', 1.6) @ R('Y', -1.2)

    def soft(p):
        roof = np.clip((p[:, 2] - 1.0) / 0.5, 0, 1)
        z = p[:, 2] - 0.15 * roof ** 1.5 * np.exp(-((p[:, 0] + 0.35) / 0.55) ** 2 - ((p[:, 1] - 0.12) / 0.5) ** 2)
        q = np.c_[p[:, 0], p[:, 1] - 0.05 * roof * np.sign(p[:, 1]), z]
        return q + 0.022 * np.c_[np.zeros(len(p)), noise(p, 0.45, 5), noise(p, 0.5, 6)] * np.clip(p[:, 2] / 0.6, 0, 1)[:, None]

    door = lambda c, e: c.y > 0.45 and -0.27 - e < c.x < 0.60 + e and 0.345 - e < c.z < 1.43 + e
    hood = lambda c, e: 0.76 - e < c.x < 1.70 + e and c.z > 0.80 - e and abs(c.y) < 0.36 + e
    dcut = [((-0.27, 0, 0), (1, 0, 0)), ((0.60, 0, 0), (1, 0, 0)), ((0, 0, 0.345), (0, 0, 1)), ((0, 0, 1.43), (0, 0, 1))]
    hcut = [((0.76, 0, 0), (1, 0, 0)), ((1.70, 0, 0), (1, 0, 0)), ((0, 0.36, 0), (0, 1, 0)), ((0, -0.36, 0), (0, 1, 0)), ((0, 0, 0.80), (0, 0, 1))]
    leaves, lids, rest = [Geo(), Geo(), Geo()], [Geo(), Geo(), Geo()], []
    for role, keep, g in body:
        if role == 'shell':
            g, a = part_off(g, dcut, door)
            leaves[keep] = leaves[keep] + a
            if keep:
                g, b = part_off(g, hcut, hood)
                lids[keep] = lids[keep] + b
        rest.append((role, keep, g))
    skin, lining, fit, frame = group(rest, soft)
    hinge = H @ T(0.60, 0.80, 0.8) @ R('Z', 62) @ R('X', -7) @ T(-0.60, -0.80, -0.83)
    lid, sprung = T(1.62, -1.08, -0.72) @ R('Z', 28) @ R('X', 9), lambda p: p + np.c_[np.zeros((len(p), 2)), 0.10 * (p[:, 0] - 1.2) ** 2]
    parts = [
        Part('skin', skin, (1900, 460, 88), H, flat=0, wound=True), Part('lining', lining, (1000, 190, 24), H, dens=0.35, soot=0.5, wound=True, under=('skin', L.tuck)),
        Part('fit', fit, (420, 40, 0), H, dens=0.8, wound=True), Part('frame', frame, (330, 60, 0), H, dens=0.4, soot=0.35, wound=True),
        Part('door', leaves[2], (130, 44, 12), hinge, wound=True), Part('doorin', leaves[1], (110, 36, 8), hinge, dens=0.5, soot=0.3, wound=True, under=('door', L.tuck)),
        Part('hood', lids[2].map(sprung), (80, 28, 10), lid, wound=True), Part('hoodin', lids[1].map(sprung), (70, 22, 6), lid, dens=0.5, soot=0.4, wound=True, under=('hood', L.tuck)),
        Part('seat', springs(0.46, 0.46, 0.44, 3), (150, 0, 0), [H @ T(0.02, s * 0.28, 0.52) for s in (1, -1)], dens=0.6), Part('bench', springs(1.0, 0.46, 0.40, 4), (150, 0, 0), H @ T(-0.86, 0, 0.55), dens=0.6),
        Part('scrap', total([sheet(star(0, 0, 0.16, 90 + i, 9, 0.10, 0.4), 0.006, step=0.1, seed=90 + i).at(T(x, y, 0.025), R('Z', i * 67), R('X', 8)) for i, (x, y) in enumerate([(1.95, 0.72), (0.2, -1.0), (-1.2, 0.98), (-1.9, -0.6), (0.1, 1.3)])]), (50, 10, 0), dens=0.7),
    ]
    turn = {0: 18, 2: 18}
    for g, at in wheels:
        at = [H @ q @ R('Z', turn.get(i, 0)) for i, q in enumerate(at)]
        parts.append(Part(f'rim{len(parts)}', g, (110, 28, 8), [T(q.translation.x, q.translation.y, 0.215) @ q.to_3x3().to_4x4() for q in at], dens=1.2, soot=0.1))
    vents = [(0.0, 0.0, 1.30, 0.75, 0.6, 0.9), (-0.55, 0.85, 1.1, 0.30, 0.5, 1.0), (0.15, -0.85, 1.1, 0.35, 0.5, 1.0), (-0.65, -0.85, 1.1, 0.30, 0.5, 0.9), (1.2, 0, 0.75, 0.50, 0.7, 1.0), (1.2, 0.7, 0.3, 0.35, 0.7, 0.8), (-1.2, -0.7, 0.3, 0.35, 0.7, 0.8), (-1.2, 0.7, 0.3, 0.35, 0.7, 0.7)]
    return Wreck('v4', parts, vents, ash=0.75, seed=61, cage=0.06)


def van():
    body, wheels = pieces(car.van)
    H = T(0, 0.98, 0.78) @ R('X', 86) @ R('Y', 1.0)

    def soft(p):
        side = np.clip((p[:, 1] + 0.95) / 1.7, 0, 1)
        dent = 0.16 * side * np.exp(-((p[:, 0] + 0.9) / 0.6) ** 2 - ((p[:, 2] - 1.15) / 0.45) ** 2)
        flat = 0.06 * smooth(-0.66, -0.80, p[:, 1])
        return p + np.c_[np.zeros(len(p)), flat - dent, np.zeros(len(p))] + 0.024 * np.c_[np.zeros(len(p)), noise(p, 0.45, 5), noise(p, 0.5, 6)]

    rear = lambda c, e: c.x < -1.95 + e * 0.1 and c.y > 0.02 - e and 0.42 - e < c.z < 1.60 + e
    rcut = [((0, 0.02, 0), (0, 1, 0)), ((0, 0, 0.42), (0, 0, 1)), ((0, 0, 1.60), (0, 0, 1))]
    leaves, rest = Geo(), []
    for role, keep, g in body:
        if keep == 1 and g.v[:, 2].min() > 1.1 and np.abs(g.v[:, 1]).min() > 0.77:
            continue
        if role == 'shell':
            g, a = part_off(g, rcut, rear)
            leaves = leaves + (a if keep else Geo())
        rest.append((role, keep, g))
    skin, lining, fit, frame = group(rest, soft)
    hinge = H @ T(-1.99, 0.70, 0) @ R('Z', -74) @ T(1.99, -0.70, 0)
    parts = [
        Part('skin', skin, (2060, 490, 96), H, flat=0, wound=True), Part('lining', lining, (1000, 190, 24), H, dens=0.35, soot=0.5, wound=True, under=('skin', L.tuck)),
        Part('fit', fit, (420, 40, 0), H, dens=0.8, wound=True), Part('frame', frame, (460, 90, 20), H, dens=0.8, soot=0.1, wound=True),
        Part('door', leaves, (150, 40, 12), hinge), Part('seat', springs(0.46, 0.46, 0.44, 5), (150, 0, 0), [H @ T(0.05, s * 0.28, 0.54) for s in (1, -1)], dens=0.6),
        Part('scrap', total([sheet(star(0, 0, 0.17, 70 + i, 9, 0.11, 0.4), 0.006, step=0.1, seed=70 + i).at(T(x, y, 0.025), R('Z', i * 67), R('X', 8)) for i, (x, y) in enumerate([(1.8, 0.9), (0.4, -1.05), (-1.2, 1.0), (-2.2, -0.5)])]), (40, 8, 0), dens=0.7),
    ]
    for g, at in wheels:
        parts.append(Part(f'rim{len(parts)}', g, (110, 28, 8), [H @ q for q in at], dens=1.2, soot=0.1))
    vents = [(0.2, -0.1, 0.9, 0.7, 0.8, 0.9), (1.2, 0.2, 0.8, 0.5, 0.9, 1.0), (-2.0, 0.0, 0.8, 0.6, 0.9, 1.0), (0.2, 0.4, 1.5, 0.35, 0.4, 1.0), (-0.9, 0.3, 1.5, 0.45, 0.4, 0.6)]
    return Wreck('v5', parts, vents, ash=0.75, seed=67, cage=0.06)


FALLEN = R('X', 90)


def rims(h, places):
    every = [(name, i) for name in h.parts if name.startswith('rim') for i in range(len(h.parts[name]))]
    for (name, i), (x, y, tilt, roll) in zip(every, places):
        h.lay(name, x, y, i * 40, tilt, roll, i=i, turn=FALLEN, angle=40)


def saloon_flat(h):
    seams = [(0.72, 0, 8, 0.22), (-0.35, 0, -16, -0.30), (0, 0.12, 84, -0.42), (-1.15, 0, 20, 0.22)]
    steps = [(0.16, 0.02, 0), (0.52, 0.15, 0.16), (0.93, 0.25, 0.02), (1.52, 0.43, 0)]
    h.fold('lining', steps, seams, 0.72, most=520)
    h.fold('frame', steps, seams, 0.72)
    h.fold('skin', steps, seams, angle=16, most=1500)
    h.lay('hood', 1.35, 0.55, 28, -6, -13, top=0.46, angle=24)
    h.lay('door', -0.15, 1.25, 14, 2, 6, low=-0.05, turn=FALLEN, angle=24)
    rims(h, [(2.05, 0.85, 6, 8), (1.55, -1.02, -7, 6), (-1.75, 1.0, 5, -8), (-0.95, -0.92, 4, 44)])


def van_flat(h):
    seams = [(0.75, 0, 10, 0.20), (-0.5, 0, -14, -0.26), (0, 0.1, 82, -0.32), (-1.5, 0, 24, 0.20)]
    steps = [(0.0, 0.02, 0), (0.80, 0.19, 0.15), (1.66, 0.43, 0)]
    side = T(0, 0.98, 0.83) @ R('X', 90)
    h.fold('lining', steps, seams, 0.72, most=520, turn=side)
    h.fold('frame', steps, seams, 0.72, turn=side)
    h.fold('skin', steps, seams, angle=16, most=1600, turn=side)
    h.lay('door', -2.45, 0.35, 12, 5, 8, turn=R('Y', 90), angle=24)
    rims(h, [(1.65, 1.25, 6, 8), (0.45, 1.42, -7, 6), (-1.45, 1.08, 5, -46), (-0.6, -1.45, 6, -7)])


def after(out, kind, plans):
    """{v<v>x: its steps} of every vehicle; plans = {v: (build, plan)}."""
    made = {}
    for v, (build, plan) in plans.items():
        h = Heavy(out, 'all', build, v)
        plan(h)
        made[f'v{v}x'] = h.steps(kind, 'c', k.budget(kind))
    return made


def export(out, kind, plans):
    """Writes the baked vehicles and what a tank leaves of them to art/props/_raw and takes their pictures."""
    obs = [o for m in collect(out, ['all'], kind, 'c').values() for o in m] + [o for m in after(out, kind, plans).values() for o in m]
    print('[levels]', [(o.name, k.tris(o)) for o in obs])
    L.write_raw(kind, 'wrecks', obs)
    mat = baked(out, 'all')
    for o in obs:
        o.data.materials[0] = mat
    show(obs, out)


PLANS = {4: (saloon, saloon_flat), 5: (van, van_flat)}


def main():
    out, what = Path(k.argv()[0]), k.argv()[1]
    k.reset()
    if what == 'flat':
        drafts(out, {'c': 'all'}, lambda: after(out, 'car', PLANS))
        return
    if what == 'look':
        for f in (saloon, van):
            w = make(f)
            for o in draft(w, out / f'draft_{w.name}', views=((38, 14), (-48, 14), (160, 24)), samples=24):
                bpy.data.objects.remove(o)
        return
    if what == 'bake':
        finish([make(saloon), make(van)], out, 'all')
        save(out)
        k.reset()
    export(out, 'car', PLANS)


if __name__ == '__main__':
    main()
