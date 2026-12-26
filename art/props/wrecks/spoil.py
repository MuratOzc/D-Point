"""Heaps: 0 a house in pieces, 1 stones and gravel, 2 scrap metal. 6.4 x 5.2 m, 2.2 m high.
-- <out folder> <variant> look      or      -- <out folder> bake      bake also exports, `join` only that"""
import sys
from pathlib import Path

from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from flat import *  # noqa: F403,E402

HX, HY, HZ = 3.2, 2.6, 2.2
STEPS = (1500, 400, 90)
BRICK, STONE, WOOD, IRON, FINES = range(5)
TINTS = {BRICK: [(0.36, 0.125, 0.070), (0.29, 0.095, 0.055), (0.42, 0.18, 0.10), (0.24, 0.085, 0.055)], STONE: [(0.46, 0.43, 0.38), (0.38, 0.36, 0.33), (0.52, 0.48, 0.41)],
         WOOD: [(0.22, 0.155, 0.10), (0.30, 0.23, 0.16), (0.12, 0.085, 0.06)], IRON: [(0.20, 0.085, 0.040), (0.13, 0.060, 0.035), (0.27, 0.13, 0.060)]}


def heap(x, y, seed):
    """Height of the bare heap: a few tips run together, gone at a ragged foot."""
    g, r = rng(seed), noise(np.c_[np.arctan2(y / HY, x / HX) * 1.6, np.zeros((len(x), 2))], 0.55, seed)
    d = np.hypot(x / HX, y / HY) / (0.93 + 0.09 * r)
    out = np.zeros(len(x))
    for i in range(4):
        cx, cy, h, w = g.uniform(-0.42, 0.42), g.uniform(-0.36, 0.36), g.uniform(0.55, 0.86) if i else 0.90, g.uniform(0.62, 0.95)
        out = np.maximum(out, h * np.clip(1 - np.hypot(x / HX - cx * (i > 0), y / HY - cy * (i > 0)) / w, 0, 1) ** 0.85)
    p = np.c_[x, y, np.zeros(len(x))]
    return (out * HZ * (1 + 0.16 * fbm(p, 1.1, seed + 3)) + 0.10 * fbm(p, 0.5, seed + 5)) * smooth(1.0, 0.72, d) - 0.05 * smooth(0.9, 1.05, d)


def hulls(n, seed, flat):
    g, out = rng(seed), []
    for i in range(n):
        p = g.normal(size=(13, 3))
        p /= np.linalg.norm(p, axis=1)[:, None] ** 0.8
        p = np.clip(p, -0.72, 0.72) * (0.72, 0.58, 0.5 * flat)
        bm = bmesh.new()
        for q in p:
            bm.verts.new(q)
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=[e for e in r['geom_interior'] if isinstance(e, bmesh.types.BMVert)], context='VERTS')
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.verts.index_update()
        out.append((np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])))
        bm.free()
    return out


def crumbs(seed, mixture, count, big):
    """Loose pieces all over the heap: (vertices, triangles, own coordinates, kind, tint)."""
    g = rng(seed + 50)
    cube = box(0, 0, 0, 1, 1, 1)
    block = (cube.v, np.array([t for q in cube.f for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]))
    rocks, slabs = hulls(24, seed, 1.0), hulls(16, seed + 1, 0.45)
    a, q = g.uniform(0, TAU, count), np.sqrt(g.uniform(0, 1.10, count))
    x, y = np.cos(a) * q * HX, np.sin(a) * q * HY
    e = 0.05
    z = heap(x, y, seed)
    nx, ny = (z - heap(x + e, y, seed)) / e, (z - heap(x, y + e, seed)) / e
    V, F, L, K, C, n = [], [], [], [], [], 0
    for i in range(count):
        kind = g.choice(len(mixture), p=mixture)
        s = big * (0.045 + 0.30 * g.uniform() ** 4.0)
        if kind == BRICK:
            v, f = block
            size = np.array([0.245 * (1 if g.uniform() < 0.35 else g.uniform(0.35, 0.9)), 0.118, 0.066])
        elif kind == WOOD:
            v, f = block
            size = np.array([g.uniform(0.25, 1.1), g.uniform(0.04, 0.12), g.uniform(0.02, 0.05)])
        elif kind == IRON:
            v, f = slabs[g.integers(len(slabs))]
            size = np.array([s * 2.6, s * 1.7, 0.03])
        else:
            v, f = (rocks if kind == FINES or g.uniform() < 0.6 else slabs)[g.integers(16)]
            size = np.full(3, s * (0.55 if kind == FINES else 1.7))
        v = v * size
        v = v + g.normal(0, 0.004, v.shape)
        lie = Vector((nx[i], ny[i], 1)).normalized().to_track_quat('Z', 'X').to_matrix().to_4x4()
        m = T(x[i], y[i], z[i] + size[2] * g.uniform(0.0, 0.45)) @ lie @ R('Z', g.uniform(0, 360)) @ R('X', g.normal(0, 24)) @ R('Y', g.normal(0, 24))
        c = np.array((TINTS[STONE] if kind == FINES else TINTS[kind])[g.integers(3)]) * g.uniform(0.75, 1.25)
        V.append(move(m, v)), F.append(f + n), L.append(v + g.uniform(0, 5, 3)), K.append(np.full(len(v), kind)), C.append(np.repeat(c[None], len(v), 0))
        n += len(v)
    return np.vstack(V), np.vstack(F), np.vstack(L), np.concatenate(K), np.vstack(C)


def stuff(dust, dark):
    """Rubble: every piece has its own tint and photo, fine dirt lies in the gaps and on top."""
    N = Nodes('stuff')
    loc, p = N.n('Attribute', 1, {'attribute_name': 'loc'}), N.n('Attribute', 1, {'attribute_name': 'p0'})
    tint, kind = N.n('Attribute', 0, {'attribute_name': 'tint'}), N.n('Attribute', 2, {'attribute_name': 'kind'})
    fine, mid = N.noise(p, 19, 0.7), N.noise(p, 3.3, 0.6)
    is_ = lambda i: N.math('COMPARE', kind, i)
    grey = lambda f, s: N.n('RGBToBW', Color=N.img(WALLS / f, loc, s))
    lum = N.n('RGBToBW', Color=N.img(WALLS / 'concrete.webp', loc, 0.55))
    lum = N.n('Mix', 0, None, i0=is_(WOOD), i2=lum, i3=grey('planks.webp', 0.5))
    lum = N.n('Mix', 0, None, i0=is_(IRON), i2=lum, i3=grey('rust.webp', 0.6))
    lum = N.n('Mix', 0, None, i0=is_(STONE), i2=lum, i3=grey('rock.webp', 0.5))
    lum = N.n('Mix', 0, None, i0=is_(FINES), i2=lum, i3=grey('rubble.webp', 0.45))
    lum = N.math('MULTIPLY', N.math('ADD', lum, N.math('MULTIPLY', N.math('SUBTRACT', fine, 0.5), 0.35)), 2.6)
    col = N.mix(tint, N.n('CombineColor', Red=lum, Green=lum, Blue=lum), 1.0, 'MULTIPLY')
    bev = N.n('Bevel', props={'samples': 6}, Radius=0.012)
    turn = N.n('VectorMath', 1, {'operation': 'DOT_PRODUCT'}, i0=bev, i1=N.n('NewGeometry', 1))
    col = N.mix(col, N.mix(col, (1.6, 1.5, 1.4, 1), 1.0, 'MULTIPLY'), N.step(turn, 0.985, 0.85))
    up = N.n('SeparateXYZ', 2, Vector=N.n('NewGeometry', 1))
    lay = N.math('MULTIPLY', N.step(up, 0.35, 0.95), N.step(N.math('ADD', N.math('MULTIPLY', mid, 0.6), N.math('MULTIPLY', fine, 0.4)), 0.42, 0.60))
    ao = N.n('AmbientOcclusion', 1, {'samples': 12}, Distance=0.22)
    gap = N.step(ao, 0.85, 0.35)
    dirt = N.mix((*dust, 1), (*(c * 0.62 for c in dust), 1), N.step(fine, 0.40, 0.62))
    col = N.mix(col, dirt, N.math('MAXIMUM', N.math('MULTIPLY', lay, 0.62), N.math('MULTIPLY', gap, 0.55)))
    col = N.mix(col, (*dark, 1), N.step(ao, 0.62, 0.12, 0, 0.92))
    h = N.math('ADD', N.math('MULTIPLY', lum, 0.35), N.math('MULTIPLY', fine, 0.5))
    return N.end(col, N.math('ADD', N.math('MULTIPLY', fine, 0.2), 0.76, True), 0.0, N.n('Bump', Strength=0.5, Distance=0.010, Height=h, Normal=bev))


class Heap(Wreck):
    """The first part is the heap itself: its fine model is the ground with all the crumbs on it."""

    def __init__(self, name, seed, mixture, count, big, dust, parts, **kw):
        super().__init__(name, [Part('heap', Geo([(0, 0, 0)]), (1000, 260, 64), dens=1.0, flat=0, mat='stuff')] + parts, seed=seed, mats={'stuff': lambda: stuff(dust, (0.020, 0.017, 0.014))}, cage=0.24, **kw)
        self.mix, self.count, self.big, self.dust = mixture, count, big, dust
        n, m = 150, 124
        gx, gy = np.meshgrid(np.linspace(-1.08, 1.08, n) * HX, np.linspace(-1.08, 1.08, m) * HY, indexing='ij')
        z = heap(gx.ravel(), gy.ravel(), seed)
        v = np.c_[gx.ravel(), gy.ravel(), z + 0.035 * fbm(np.c_[gx.ravel(), gy.ravel(), z], 0.12, seed + 9) * (z > 0)]
        i = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)).ravel()
        base = np.vstack([np.c_[i, i + m, i + m + 1], np.c_[i, i + m + 1, i + 1]])
        cv, cf, cl, ck, cc = crumbs(seed, mixture, count, big)
        g = rng(seed)
        ground = np.repeat(np.array(dust)[None] * 0.9, len(v), 0) * (1 + 0.25 * noise(v, 0.3, seed))[:, None]
        self.floor = len(base)
        self.solid = np.vstack([v, cv]), np.vstack([base, cf + len(v)]), np.vstack([v * (1, 1, 1), cl]), np.concatenate([np.full(len(v), FINES), ck]), np.vstack([ground, cc])
        tree = BVHTree.FromPolygons([tuple(q) for q in self.solid[0]], [tuple(int(j) for j in t) for t in self.solid[1]])
        nx, ny = 46, 38
        top = []
        for a in np.linspace(-1, 1, nx):
            for b in np.linspace(-1, 1, ny):
                s = min(1, 1 / max(1e-6, math.hypot(a, b))) * max(abs(a), abs(b)) if a or b else 0
                x, y = a * (s / max(abs(a), abs(b), 1e-6)) * HX * 1.06, b * (s / max(abs(a), abs(b), 1e-6)) * HY * 1.06
                h = tree.ray_cast(Vector((x, y, 9)), Vector((0, 0, -1)))[0]
                top.append((x, y, (h.z if h else 0.0) if s < 0.985 else -0.10))
        top = np.array(top)
        z = np.pad(top[:, 2].reshape(nx, ny), 1, mode='edge')
        soft = sum(z[1 + a:nx + 1 + a, 1 + b:ny + 1 + b] * (2 - abs(a)) * (2 - abs(b)) for a in (-1, 0, 1) for b in (-1, 0, 1)) / 16
        top[:, 2] = (0.35 * z[1:-1, 1:-1] + 0.65 * soft).ravel()
        i = (np.arange(nx - 1)[:, None] * ny + np.arange(ny - 1)).ravel()
        self.parts[0].low = Geo(top, np.vstack([np.c_[i, i + ny, i + ny + 1], np.c_[i, i + ny + 1, i + 1]]))
        del g

    def highs(self):
        v, f, loc, kind, tint = self.solid
        rest, first = self.parts[1:], self.parts[0]
        me = bpy.data.meshes.new('heap_high')
        me.from_pydata([tuple(q) for q in v], [], [tuple(int(j) for j in t) for t in f])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.faces.ensure_lookup_table()
        bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces[:self.floor] if f.normal.z < 0])
        bm.to_mesh(me)
        bm.free()
        me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', loc.astype(np.float32).ravel())
        me.attributes.new('p0', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.astype(np.float32).ravel())
        me.attributes.new('kind', 'FLOAT', 'POINT').data.foreach_set('value', kind.astype(np.float32))
        me.attributes.new('tint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[tint, np.ones(len(tint))].astype(np.float32).ravel())
        me.materials.append(self.mats['stuff']())
        ob = bpy.data.objects.new('heap_high', me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts = rest
        out = [ob] + super().highs()
        self.parts = [first] + rest
        for o, p in zip(out[1:], rest):
            if p.mat == 'stuff':
                n = len(o.data.vertices)
                o.data.attributes.new('kind', 'FLOAT', 'POINT').data.foreach_set('value', np.full(n, p.kind, np.float32))
                o.data.attributes.new('tint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile(np.array([*p.tint, 1], np.float32), n))
        return out


def rock_part(name, geo, tris, at, kind, tint, **kw):
    p = Part(name, geo, tris, at, mat='stuff', **kw)
    p.kind, p.tint = kind, tint
    return p


def lying(x, y, seed, yaw, tip=0.0, roll=0.0, up=0.0, span=0.0):
    """Place on the heap: height of the surface there, then tipped. `span` = length of a long piece that rests on the slope; `tip` is added to that."""
    c, q = math.cos(math.radians(yaw)) * span * 0.36, math.sin(math.radians(yaw)) * span * 0.36
    a, b = heap(np.array([x - c, x + c]), np.array([y - q, y + q]), seed)
    return T(x, y, float(a + b) / 2 + up) @ R('Z', yaw) @ R('Y', -tip - (math.degrees(math.atan2(b - a, span * 0.72)) if span else 0)) @ R('X', roll)


def slab(w, d, t, seed):
    """Broken piece of a concrete floor."""
    g = rng(seed)
    return sheet(star(0, 0, w / 2, seed, 9, d / 2, 0.30), t, step=0.2, seed=seed, torn=None).at(R('Z', g.uniform(0, 360)))


def walling(w, h, seed):
    """Piece of a brick wall that fell in one lump, courses stepped along the break."""
    rows, g, out = max(2, round(h / 0.077)), rng(seed), Geo()
    if Q.low:
        return sheet([(-w / 2, 0), (w / 2, 0), (w * 0.42, h * 0.55), (w * 0.18, h), (-w * 0.30, h * 0.92), (-w * 0.46, h * 0.4)], 0.24, step=1.0, seed=seed)
    for i in range(rows):
        z = (i + 0.5) / rows * h
        a = np.interp(z, [0, h * 0.4, h * 0.92, h], [-w / 2, -w * 0.46, -w * 0.30, -w * 0.1])
        b = np.interp(z, [0, h * 0.55, h], [w / 2, w * 0.42, w * 0.18])
        x = a + g.uniform(-0.12, 0)
        while x < b:
            out = out + box(x + 0.12, z, -0.12, 0.238, h / rows - 0.010, 0.23 + g.uniform(-0.012, 0.012))
            x += 0.25
    return out + box(0, h * 0.45, -0.12, w * 0.78, h * 0.86, 0.215)


def girder(l, h=0.20, w=0.10, bend=0.0):
    n = 2 if Q.low else 14
    out = Geo()
    for y, z, sy, sz in ((0, h / 2, w, 0.014), (0, -h / 2, w, 0.014), (0, 0, 0.010, h)):
        p = [((i / n - 0.5) * l) for i in range(n + 1)]
        v = [(x, y + a * sy / 2, z + b * sz / 2) for x in p for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [(i * 4 + j, i * 4 + 4 + j, i * 4 + 4 + (j + 1) % 4, i * 4 + (j + 1) % 4) for i in range(n) for j in range(4)] + [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
        out = out + Geo(v, f)
    return out.map(lambda q: q + np.c_[np.zeros(len(q)), bend * (q[:, 0] / l * 2) ** 2, bend * 0.5 * np.sin(q[:, 0] * 2)])


def corrugated(w, d, seed, bend=0.35):
    g = sheet([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], 0.006, step=0.045 if not Q.low else 0.18, torn={1: 0.10}, seed=seed)
    wave = 0.0 if Q.low else 0.014
    return g.map(lambda p: np.c_[p[:, :2], p[:, 2] + wave * np.sin(p[:, 1] * TAU / 0.076) + bend * p[:, 0] ** 2 * 0.35 + 0.10 * fbm(p, 0.9, seed)])


def rubble():
    s = 11
    at = lambda x, y, yaw, tip=0.0, roll=0.0, up=0.0, span=0.0: lying(x, y, s, yaw, tip, roll, up, span)
    bars = total([pipe(curve([(x, y, 0), (x + 0.35, y + 0.03, 0.04), (x + 0.62, y + e, 0.20 + e), (x + 0.75, y + e * 2, 0.45)], 0.12), 0.011, 6) for x, y, e in ((0.55, -0.25, 0.08), (0.58, 0.0, -0.06), (0.55, 0.22, 0.12))])
    parts = [
        rock_part('slab', slab(1.7, 1.25, 0.17, 3), (34, 12, 4), at(0.9, -0.75, 20, -24, 16, 0.16), STONE, (0.47, 0.44, 0.39)),
        rock_part('slab2', slab(1.3, 1.0, 0.15, 4), (30, 10, 0), at(-1.55, -1.05, 130, 18, -20, 0.10), STONE, (0.42, 0.40, 0.36)),
        rock_part('slab3', slab(1.0, 0.8, 0.15, 8), (26, 8, 0), at(-0.4, 1.35, 70, 30, 24, 0.12), STONE, (0.50, 0.46, 0.41)),
        rock_part('wall', walling(1.25, 0.9, 5), (24, 12, 4), at(-0.75, -0.35, -35, -32, 12, 0.18), BRICK, (0.33, 0.115, 0.066)),
        rock_part('wall2', walling(0.9, 0.62, 6), (22, 10, 0), at(1.75, 0.75, 60, -12, 25, 0.12), BRICK, (0.30, 0.105, 0.062)),
        rock_part('beam', box(0, 0, 0, 2.7, 0.18, 0.20), (12, 12, 4), [at(0.15, 0.75, 28, 7, 10, 0.16, 2.7), at(-1.75, 0.45, -62, -8, -14, 0.10, 2.7), at(1.3, -1.35, 160, 5, 30, 0.10, 2.7)], WOOD, (0.20, 0.14, 0.092), dens=1.1),
        rock_part('plank', box(0, 0, 0, 1.9, 0.20, 0.035), (12, 4, 0), [at(0.6, 1.5, -20, -7, 14, 0.12, 1.9), at(-1.1, 1.0, 105, 9, -8, 0.14, 1.9), at(-0.2, -1.6, 12, 6, 26, 0.12, 1.9), at(1.95, -0.3, 75, -8, 10, 0.12, 1.9)], WOOD, (0.27, 0.20, 0.135), dens=1.0),
        Part('bars', bars, (40, 0, 0), at(0.9, -0.75, 20, -24, 16, 0.08), dens=0.8),
        Part('tin', corrugated(1.5, 0.85, 7), (44, 14, 0), at(-2.0, -0.2, 200, -20, -10, 0.12), dens=0.8, soot=0.05),
    ]
    return Heap('v0', s, [0.52, 0.20, 0.05, 0.01, 0.22], 2100, 1.0, (0.36, 0.30, 0.235), parts, ash=0.2)


def stones():
    s = 23
    at = lambda x, y, yaw, tip=0.0, roll=0.0, up=0.0, span=0.0: lying(x, y, s, yaw, tip, roll, up, span)
    def boulder(size, seed):
        v, f = hulls(1, seed, 0.95)[0]
        g = Geo(v * size, f)
        if Q.low:
            return g
        ob = mesh('b', g)
        refine(ob, 0.09 * size)
        q = coords(ob.data)
        out = Geo(q, [tuple(p.vertices) for p in ob.data.polygons])
        bpy.data.objects.remove(ob)
        return out.map(lambda p: p + p / np.maximum(np.linalg.norm(p, axis=1), 1e-6)[:, None] * (0.05 * size * fbm(p, 0.4 * size, seed))[:, None])
    spots = [(0.3, -0.9, 1.15), (-1.35, -0.7, 0.95), (1.45, -0.55, 0.85), (-0.45, 1.05, 1.0), (1.2, 1.15, 0.75), (-2.15, 0.55, 0.8), (2.35, 0.35, 0.65), (0.55, 0.15, 0.7)]
    parts = [rock_part(f'b{i}', boulder(q, 300 + i), (30, 12, 4 if i < 3 else 0), at(x, y, i * 77, i * 31 % 40 - 20, i * 17 % 40 - 20, q * 0.10), STONE, TINTS[STONE][i % 3]) for i, (x, y, q) in enumerate(spots)]
    parts.append(rock_part('plank', box(0, 0, 0, 2.1, 0.20, 0.045), (12, 4, 0), [at(-0.7, -1.55, 25, 6, 18, 0.08, 2.1), at(1.9, 1.2, 130, -5, -14, 0.08, 2.1)], WOOD, (0.25, 0.18, 0.12)))
    return Heap('v1', s, [0.0, 0.50, 0.012, 0.0, 0.488], 2300, 1.15, (0.33, 0.265, 0.19), parts, ash=0.2)


def scrap():
    s = 37
    at = lambda x, y, yaw, tip=0.0, roll=0.0, up=0.0, span=0.0: lying(x, y, s, yaw, tip, roll, up, span)
    bent = lambda w, d, t, seed, b, **kw: sheet([(-w / 2, -d / 2), (w / 2, -d / 2 * 0.8), (w / 2 * 0.9, d / 2), (-w / 2, d / 2)], t, step=0.12, torn={0: 0.10, 2: 0.10}, seed=seed, **kw).map(lambda p: p + np.c_[np.zeros((len(p), 2)), b * p[:, 0] ** 2 + 0.12 * fbm(p, 0.7, seed)])
    rim = lathe([(-0.11, 0.0), (-0.11, 0.30), (-0.13, 0.36), (-0.13, 0.40), (0.13, 0.40), (0.13, 0.36), (0.09, 0.30), (0.0, 0.26), (0.03, 0.12), (0.10, 0.10), (0.10, 0)], 26) if not Q.low else lathe([(-0.12, 0), (-0.12, 0.40), (0.12, 0.40), (0.02, 0.24), (0.10, 0)], 10, wave=lambda i: 1)
    drum = lathe([(-0.44, 0), (-0.44, 0.29), (0.44, 0.29), (0.44, 0)] if Q.low else [(-0.42, 0), (-0.42, 0.275), (-0.44, 0.29), (-0.15, 0.285), (-0.14, 0.30), (-0.13, 0.285), (0.13, 0.285), (0.14, 0.30), (0.15, 0.285), (0.44, 0.29), (0.42, 0.275), (0.42, 0)], 24)
    drum = drum.map(lambda p: np.c_[p[:, 0] * (1 - 0.35 * np.exp(-((p[:, 2] - 0.1) / 0.22) ** 2)), p[:, 1:]])
    tangle = total([pipe(curve(q, 0.16), r, 7) for q, r in (([(0, 0, -0.7), (0.15, 0.1, 0.1), (0.5, 0.2, 0.5), (0.95, 0.1, 0.45)], 0.03), ([(0.1, -0.1, -0.7), (-0.1, -0.2, 0.15), (-0.45, -0.25, 0.42), (-0.6, -0.5, 0.75)], 0.024))])
    links = total([box(i * 0.15 - 0.6, 0.03 * math.sin(i), 0.05 + 0.10 * math.sin(i * 0.8), 0.135, 0.42, 0.035).at(R('Y', 8 * math.cos(i * 0.8))) for i in range(9)]) if not Q.low else sheet([(-0.68, -0.21), (0.68, -0.21), (0.68, 0.21), (-0.68, 0.21)], 0.05, step=0.09).map(lambda p: p + np.c_[np.zeros((len(p), 2)), 0.05 + 0.10 * np.sin((p[:, 0] + 0.6) / 0.15 * 0.8)])
    parts = [
        Part('door', bent(1.35, 1.05, 0.012, 1, 0.30, holes=[[(-0.35, 0.05), (0.35, 0.05), (0.30, 0.36), (-0.30, 0.36)]]), (56, 16, 4), at(0.7, -0.95, 15, -22, 34, 0.22), dens=1.0),
        Part('armour', bent(1.5, 0.95, 0.03, 2, -0.06, holes=[star(0.3, 0.05, 0.13, 4, 10)]), (46, 14, 4), at(-1.2, -0.75, 160, 16, -26, 0.24), dens=1.0),
        Part('hood', bent(1.2, 0.95, 0.008, 3, -0.42), (44, 14, 0), at(-0.35, 1.15, 80, 10, 30, 0.34), dens=0.9),
        Part('tin', corrugated(1.7, 0.9, 9, 0.5), (48, 14, 0), at(1.75, 0.75, 120, -18, 14, 0.20), dens=0.9),
        Part('girder', girder(2.8, bend=0.25), (72, 24, 4), at(0.1, 0.25, 32, 9, 20, 0.30, 2.8), dens=1.0),
        Part('rim', rim, (70, 24, 0), [at(1.55, -1.25, 20, 0, 62, 0.24), at(-2.05, 0.55, 80, 0, -50, 0.22)], dens=1.2),
        Part('drum', drum, (32, 14, 0), at(-0.35, -1.55, 20, 86, 12, 0.24), dens=1.0),
        Part('tangle', tangle, (90, 0, 0), at(-0.2, 0.1, 100), dens=0.7),
        Part('links', links, (30, 8, 0), at(1.1, 1.45, 170, -8, 12, 0.08), dens=1.1),
    ]
    vents = [(0.6, -0.9, 0.9, 0.7, 1.0, 0.7), (-1.6, 0.6, 0.6, 0.6, 1.0, 0.8)]
    return Heap('v2', s, [0.05, 0.12, 0.05, 0.42, 0.36], 1700, 1.05, (0.20, 0.135, 0.085), parts, vents=vents, ash=0.35)


KINDS = {'0': rubble, '1': stones, '2': scrap}


def scrap_flat(h):
    """The earth is trodden down, the steel lies on it."""
    a = h.parts['heap'][0]
    a.p *= (1.04, 1.04, 1)
    a.p[..., 2] = np.where(a.p[..., 2] > 0, 0.50 * (np.maximum(a.p[..., 2], 0) / 1.9) ** 0.65, a.p[..., 2])
    o = shrink(L.to_object(a, 'earth', [], np.zeros(len(a.p), int), False), 760)
    h.made.append((L.plain(k.modifier(o, 'TRIANGULATE'), 0), 40))
    bpy.data.objects.remove(o)
    for name, x, y, turns, kw in (
            ('door', 1.15, -0.95, (20, 7, 9), {}), ('armour', -1.25, -0.70, (165, -8, 7), {}), ('hood', -0.55, 1.25, (75, 9, -6), {}), ('tin', 1.75, 0.80, (112, -7, 8), {}), ('girder', 0.1, 0.10, (28, 4, 12), {}),
            ('rim', 2.35, -1.45, (20, 9, 8), {'flat': 0.8}), ('rim', -2.35, 0.75, (70, -8, 10), {'i': 1, 'flat': 0.8}), ('drum', -0.65, -1.75, (14, 4, 0), {'turn': R('Y', 90), 'flat': 0.7}), ('links', 0.95, 1.65, (168, 3, 4), {})):
        rest = float(np.median(h.heights([(x + i * 0.3, y + j * 0.3) for i in (-1, 0, 1) for j in (-1, 0, 1)])))
        h.lay(name, x, y, *turns, low=max(0.0, rest - 0.14), angle=24, **{'flat': 0.45, **kw})


def after(out):
    """For `deliver`: rubble and stone under the press, scrap taken apart."""
    def left(models):
        made = flattened('spoil', 0.50, STEPS)({m: models[m] for m in ('v0', 'v1')})
        h = Heavy(out, 'all', scrap, 2)
        scrap_flat(h)
        return {**made, 'v2x': h.steps('spoil', 'a', STEPS)}
    return left


def main():
    out, what = Path(k.argv()[0]), k.argv()[1:]
    k.reset()
    if what[0] == 'flat':
        def run():
            h = Heavy(out, 'all', scrap, 2)
            scrap_flat(h)
            return {'v2x': h.steps('spoil', 'a', STEPS)}
        drafts(out, {'a': 'all'}, run)
        return
    if what[0] in KINDS:
        draft(make(KINDS[what[0]]), out / f'draft{what[0]}', views=((38, 16), (160, 24)), samples=24)
        return
    if what[0] == 'bake':
        levels = finish([make(KINDS[i]) for i in KINDS], out, 'all')
        save(out)
        show(levels, out)
        k.reset()
    deliver(out, ['all'], 'spoil', 1800, left=after(out), most=STEPS)


main()
