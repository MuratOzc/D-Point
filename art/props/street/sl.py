"""One kind of prop from pieces to files: finish(kind, half, make, variants). make(variant, lod, broken) returns a Geo; pieces with the same key share one picture."""
import json
import math
import os
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[2] / 'tools' / 'blender')]
import dpkit as k  # noqa: E402
import geo  # noqa: E402
from geo import CHARTS, Geo, R, S, T, aim, arc2, bar, box, card, chunk, ell, grid, lathe, lay, noise, plank, prism, rail, ring2, rnd, rng, snapped, soft, torus, tube, under  # noqa: E402,F401
from look import TEX, Mat, bands, both, build, dots, heap, lin, ribs, tiles  # noqa: E402,F401

OUT = Path(os.environ.get('STREET_OUT', TEX.parent / 'raw'))
LOOK = OUT.parent / 'look'
SIZE = 1024
BUDGET = json.loads((HERE.parents[2] / 'tools' / 'blender' / 'budget.json').read_text())


def pick(lod, *v):
    return v[min(lod, len(v) - 1)]


def _pack(rects, W):
    """Best short side fit; rects = (w, h) in whole pixels. Places as (x, y, turned) or None."""
    free, out = [(0, 0, W, W)], [None] * len(rects)
    for i in sorted(range(len(rects)), key=lambda i: -max(rects[i]) * 1e5 - min(rects[i])):
        w, h = rects[i]
        best = None
        for x, y, a, b in free:
            for q, (p, r) in enumerate(((w, h), (h, w))):
                if p <= a and r <= b:
                    c = (min(a - p, b - r), max(a - p, b - r))
                    if best is None or c < best[0]:
                        best = (c, x, y, p, r, q)
        if not best:
            return None
        _, x, y, p, r, q = best
        out[i] = (x, y, bool(q))
        new = []
        for X, Y, A, B in free:
            if x >= X + A or x + p <= X or y >= Y + B or y + r <= Y:
                new.append((X, Y, A, B))
                continue
            if x > X:
                new.append((X, Y, x - X, B))
            if x + p < X + A:
                new.append((x + p, Y, X + A - x - p, B))
            if y > Y:
                new.append((X, Y, A, y - Y))
            if y + r < Y + B:
                new.append((X, y + r, A, Y + B - y - r))
        new = sorted(set(new), key=lambda f: -f[2] * f[3])
        free = [f for n, f in enumerate(new) if not any(g[0] <= f[0] and g[1] <= f[1] and g[0] + g[2] >= f[0] + f[2] and g[1] + g[3] >= f[1] + f[3] for g in new[:n])]
    return out


def atlas(pad=3):
    """Place of every chart: key -> (x, y, scale u, scale v, turned, w, h) in pixels."""
    names = list(CHARTS)

    def sizes(s):
        out = []
        for n in names:
            w, h, _, d = CHARTS[n]
            su, sv = (min(s * d, (SIZE - 2 * pad - 2) / max(x, 1e-6)) for x in (w, h))
            out.append((max(2, math.ceil(w * su)), max(2, math.ceil(h * sv)), su, sv))
        return out
    lo, hi, best = 8.0, 4096.0, None
    for _ in range(13):
        s = math.sqrt(lo * hi)
        z = sizes(s)
        got = _pack([(a + 2 * pad, b + 2 * pad) for a, b, _, _ in z], SIZE) if sum((a + 2 * pad) * (b + 2 * pad) for a, b, _, _ in z) < SIZE * SIZE else None
        if got:
            lo, best = s, (z, got)
        else:
            hi = s
    z, got = best
    used = sum(a * b for a, b, _, _ in z) / SIZE / SIZE
    print(f'[atlas] {len(names)} charts, {lo:.0f} texels a metre, {used * 100:.0f} % used')
    big = sorted(names, key=lambda n: -CHARTS[n][0] * CHARTS[n][1] * CHARTS[n][3] ** 2)[:6]
    print('[atlas] largest', [(n, round(CHARTS[n][0], 2), round(CHARTS[n][1], 2)) for n in big])
    return {n: (x + pad, y + pad, su, sv, t, w, h) for n, (w, h, su, sv), (x, y, t) in zip(names, z, got)}


def strays(geos):
    """Charts that some face runs out of, into its neighbours on the sheet."""
    return sorted({key for g in geos for p in g.p for (key, _), uv in zip(p.ch, p.uv) if (uv.max(0) > np.add(CHARTS[key][:2], 0.002)).any()})


def place(at, key, uv):
    x, y, su, sv, t, w, h = at[key]
    u, v = uv[:, 0] * su, uv[:, 1] * sv
    return np.stack([x + h - v, y + u] if t else [x + u, y + v], 1) / SIZE


def mesh(name, g, at=None, claimed=None, mats=None, split=False):
    """Blender object of a Geo. With `claimed`, only the first use of a chart keeps its place on the sheet, the others are moved off it."""
    V, F, UV, TX, MT, VAR, MI, N = [], [], [], [], [], [], [], []
    slots = {}
    for p in g.p:
        base = sum(len(v) for v in V)
        V.append(p.v)
        F += [[base + i for i in f] for f in p.f]
        N.append(geo.corner_normals(p))
        for (key, inst), uv in zip(p.ch, p.uv):
            c = CHARTS[key]
            m = c[2]
            a = place(at, key, uv) if at else uv
            if claimed is not None and claimed.setdefault(key, inst) != inst:
                a = a + 7
            UV.append(a)
            if m.img:
                t = uv / [c[0], c[1]]
            else:
                o = np.array([rnd(key, 1), rnd(key, 2)]) * 7
                t = (np.stack([-uv[:, 1], uv[:, 0]], 1) if m.turn else uv) / m.tile + o
            TX.append(t)
            MT.append(uv)
            VAR += [rnd(key, 3)] * len(uv)
            MI.append(slots.setdefault(id(m), (len(slots), m))[0])
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.concatenate(V).tolist(), [], F)
    for n, a in (('UVMap', UV), ('tex', TX), ('met', MT)):
        me.uv_layers.new(name=n).uv.foreach_set('vector', np.concatenate(a).astype(np.float32).ravel())
    me.uv_layers.active = me.uv_layers['UVMap']
    me.uv_layers['UVMap'].active_render = True
    me.attributes.new('var', 'FLOAT', 'CORNER').data.foreach_set('value', np.array(VAR, np.float32))
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.polygons.foreach_set('material_index', np.array(MI))
    me.normals_split_custom_set(np.concatenate(N).tolist())
    for _, m in slots.values():
        me.materials.append(m if mats is None else mats(m))
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


_nets = {}


def net(m):
    if id(m) not in _nets:
        _nets[id(m)] = (build(m, f'm{len(_nets)}'), m)
    return _nets[id(m)][0]


def _flats(keys):
    """One flat sheet per chart, as large as the chart: what no model covers still gets its paint."""
    out, x = Geo(), 0.0
    for key in keys:
        w, h = CHARTS[key][:2]
        if key not in geo._soft:
            uv = np.array([(0, 0), (w, 0), (w, h), (0, h)], float)
            out.p.append(geo.Piece([(x + u, 1000, 5 + v) for u, v in uv], [[0, 1, 2, 3]], [uv], [(key, geo.tick())], [geo.tick()]))
            x += w + 1
    return out


def _fullest(groups):
    """For every chart the use that covers most of it; the first one wins unless a later one is clearly larger."""
    size, best = {}, {}
    for g in groups:
        for p in g.p:
            for use, uv in zip(p.ch, p.uv):
                a = size.setdefault(use, [uv.min(0), uv.max(0)])
                a[0], a[1] = np.minimum(a[0], uv.min(0)), np.maximum(a[1], uv.max(0))
    for (key, inst), (lo, hi) in size.items():
        a = float(np.prod(hi - lo))
        if key not in best or a > best[key][0] * 1.08:
            best[key] = (a, inst)
    return {key: -1 if CHARTS[key][2].alone else inst for key, (_, inst) in best.items()}


def _bake(groups, at, ss, keys=CHARTS):
    s = k.cycles(1)
    px = SIZE * ss
    s.render.bake.margin, s.render.bake.margin_type = 5 * ss, 'EXTEND'
    s.render.bake.use_clear = False
    claimed, front, back, softs, sculpted = _fullest(groups), [], [], [], set()
    flats = mesh('flats', _flats(keys), at, None, lambda m: net(m).m)
    for i, g in enumerate(groups):
        new, old = Geo(), Geo()
        for p in g.p:
            key = p.ch[0][0]
            if key in geo._soft and key not in sculpted:
                sculpted.add(key)
                softs.append((Geo([p]), i))
            else:
                (new if key not in geo._soft and any(claimed[c] == n for c, n in p.ch) else old).p.append(p)
        if new.p:
            front.append(mesh(f'new{i}', new, at, dict(claimed), lambda m: net(m).m))
            front[-1].location.x = i * 100
        if old.p:
            back.append(mesh(f'old{i}', old, at, None, lambda m: net(m).m))
            back[-1].location.x = i * 100
        if new.p or softs and softs[-1][1] == i:
            bpy.ops.mesh.primitive_plane_add(size=60, location=(i * 100, 0, -0.004))
    pairs = []
    for g, i in softs:
        p = g.p[0]
        key = p.ch[0][0]
        high, steps = geo._soft[key]
        v0 = steps[0][0]
        a = np.linalg.lstsq(np.c_[v0, np.ones(len(v0))], p.v, rcond=None)[0].T
        m = Matrix([list(r) for r in a] + [[0, 0, 0, 1]])
        h = k.copy(high, key + '_high')
        h.hide_render = False
        h.data.transform(m)
        _paint_high(h, CHARTS[key][2], key)
        low = mesh(key + '_low', g, at, None, lambda m: net(m).m)
        h.location.x = low.location.x = i * 100
        low.hide_render = True
        pairs.append((low, h))
    out = {}
    for kind, spp in (('col', 10), ('orm', 12), ('nor', 10)):
        im = bpy.data.images.new(kind, px, px, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        im.generated_color = (0.5, 0.5, 1, 1) if kind == 'nor' else (0.2, 0.18, 0.15, 1) if kind == 'col' else (0.8, 0, 1, 1)
        for n, _ in _nets.values():
            n.show(kind)
            n.target.image = im
            n.t.nodes.active = n.target
        s.cycles.samples = spp
        how = {'type': 'NORMAL' if kind == 'nor' else 'EMIT'}
        for obs in filter(None, ([flats], front)):
            k.only(*obs)
            bpy.ops.object.bake(use_selected_to_active=False, **how)
        for low, h in pairs:
            low.hide_render = False
            k.only(low, h)
            size = max(h.dimensions)
            bpy.ops.object.bake(use_selected_to_active=True, cage_extrusion=size * 0.02, max_ray_distance=size * 0.06, **how)
            low.hide_render = True
        a = k._pixels(im)[..., :3].copy()
        out[kind] = a.reshape(SIZE, ss, SIZE, ss, 3).mean((1, 3)) if ss > 1 else a
        bpy.data.images.remove(im)
    for n, _ in _nets.values():
        n.show('look')
    return out


def _paint_high(ob, m, key):
    """UVs in metres for a free form, from the side each face looks to."""
    me = ob.data
    n = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    li = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', li)
    fn = np.empty(len(me.polygons) * 3, np.float32)
    me.polygons.foreach_get('normal', fn)
    tot = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', tot)
    c = co.reshape(-1, 3)[li]
    a = np.repeat(np.argmax(abs(fn.reshape(-1, 3)), 1), tot)
    uv = np.where((a == 0)[:, None], c[:, [1, 2]], np.where((a == 1)[:, None], c[:, [0, 2]], c[:, [0, 1]])) / m.tile
    if m.turn:
        uv = uv[:, ::-1] * [-1, 1]
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='tex').uv.foreach_set('vector', uv.astype(np.float32).ravel())
    me.attributes.new('var', 'FLOAT', 'CORNER').data.foreach_set('value', np.full(n, rnd(key, 3), np.float32))
    me.materials.clear()
    me.materials.append(net(m).m)
    k.smooth(ob, 60)


def _skin(b):
    """The baked sheets as a Blender material, read the way the game reads them."""
    m = bpy.data.materials.new('a')
    m.use_nodes = True
    t = m.node_tree
    bs = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')

    def img(name, rgb, data):
        im = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(np.dstack([rgb, np.ones(rgb.shape[:2])]).astype(np.float32).ravel())
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = im
        return n.outputs[0]
    ao = b['orm'][..., 2:3]
    t.links.new(img('c', b['col'] * (0.7 + 0.3 * ao), False), bs.inputs['Base Color'])
    sp = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(img('o', b['orm'], True), sp.inputs[0])
    t.links.new(sp.outputs[0], bs.inputs['Roughness'])
    t.links.new(sp.outputs[1], bs.inputs['Metallic'])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(img('n', b['nor'], True), nm.inputs['Color'])
    t.links.new(nm.outputs[0], bs.inputs['Normal'])
    return m


def shot(path, obs, turn=32, lift=12, size=(1500, 620), lens=70, spp=40):
    s = k.cycles(spp)
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'AgX'
    s.render.film_transparent = False
    s.render.resolution_x, s.render.resolution_y = size
    s.world = s.world or bpy.data.worlds.new('w')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.52, 0.68, 1)
    for o in bpy.data.objects:
        o.hide_render = o not in obs
    pts = np.concatenate([np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) for o in obs])
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
    gr = bpy.context.object
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.20, 0.17, 0.12, 1)
    gr.data.materials.append(gm)
    a, e = math.radians(turn), math.radians(lift)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = lens
    back = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
    right = np.array([math.cos(a), math.sin(a), 0])
    up = np.cross(back, right)
    mid = (pts.min(0) + pts.max(0)) / 2
    tx = math.tan(cam.data.angle / 2) * 0.94
    ty = tx * size[1] / size[0]
    q = pts - mid
    d = max((abs(q @ right) / tx + q @ back).max(), (abs(q @ up) / ty + q @ back).max())
    cam.location = mid + back * d
    cam.rotation_euler = (math.pi / 2 - e, 0, a)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.8, 0.01
    sun.rotation_euler = (math.radians(50), 0, math.radians(turn + 52))
    for o in (cam, sun):
        s.collection.objects.link(o)
    s.camera = cam
    s.render.image_settings.file_format = 'JPEG'
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in (cam, sun, gr):
        bpy.data.objects.remove(o)


class Kind:
    """half = half extents in the game (x, up, depth). make(variant, lod, broken) returns a Geo."""

    def __init__(self, name, half, make, variants=1, broken=True, end=400, topple=False, size=None, lift=12, gap=0.5):
        self.limit = BUDGET[next((c for c, names in BUDGET['kinds'].items() if name in names), 'small')]
        self.name, self.half, self.make, self.variants, self.broken, self.end, self.topple, self.size, self.lift, self.gap = name, half, make, variants, broken, end, topple, size, lift, gap


def _clock(what, t=[time.time()]):
    print(f'[time] {what} {time.time() - t[0]:.1f} s')
    t[0] = time.time()


def finish(sheet, *kinds, ss=2):
    """Bakes all kinds onto one sheet: raw/<sheet>.npz, public/assets/props/<kind>.glb and look/<kind>-*.jpg. --count: only triangles and sizes; --draft: only quick pictures of the unbaked things; --keep: new models on the sheet baked last, when only shapes changed; with --repair=chart,...: these charts and the ones painted alone are baked anew; --only=a,b: only these kinds, for drafts."""
    draft = '--draft' in sys.argv
    some = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
    if some:
        kinds = [q for q in kinds if q.name in some]
    k.reset()
    sets, over = {}, []
    for l in range(3):
        for x in ('', 'x'):
            for q in kinds:
                if x and not q.broken:
                    continue
                for v in range(q.variants):
                    g = sets[q.name, v, x, l] = q.make(v, l, bool(x))
                    lo, hi = g.box()
                    if g.tris() > q.limit[l]:
                        over.append(f'{q.name} v{v}{x} lod{l}: {g.tris()} of {q.limit[l]}')
                    print(f'[{q.name}] v{v}{x} lod{l} {g.tris()} tris, x {lo[0]:.2f}..{hi[0]:.2f} y {lo[1]:.2f}..{hi[1]:.2f} z {lo[2]:.2f}..{hi[2]:.2f}' + (f'  (box {q.half[0]} {q.half[2]} {2 * q.half[1]})' if l == 0 and not x else ''))
    _clock('pieces')
    for o in over:
        print('[over]', o)
    if '--count' in sys.argv:
        return

    def row(q, objs):
        w = [np.array(o.bound_box)[:, 0] for o in objs]
        x = 0
        for o, b in zip(objs, w):
            o.location = (x - b.min(), 0, 0)
            x += b.max() - b.min() + q.gap
        bpy.context.view_layer.update()
        return objs
    if draft:
        for q in kinds:
            for x in ('', 'x') if q.broken else ('',):
                shot(LOOK / f'{q.name}-draft{x}.jpg', row(q, [mesh(f'v{v}{x}', sets[q.name, v, x, 0], None, None, lambda m: net(m).m) for v in range(q.variants)]), lift=q.lift + (8 if x else 0), size=(1200, 500), spp=12)
            shot(LOOK / f'{q.name}-draftl.jpg', row(q, [mesh(f'l{v}{l}', sets[q.name, v, '', l], None, None, lambda m: net(m).m) for v in range(min(2, q.variants)) for l in range(3)]), lift=q.lift, size=(1200, 500), spp=8)
        _clock('pictures')
        return
    if over:
        raise SystemExit('too many triangles')
    if strays(sets.values()):
        raise SystemExit(f'faces outside their charts: {strays(sets.values())}')
    at = atlas()
    if '--keep' in sys.argv:
        a = np.load(OUT / f'{sheet}.npz')
        if str(a['layout']) != repr(at):
            raise SystemExit('the sheet is laid out differently now, bake it again')
        a = {n: a[n].astype(np.float32) / 65535 for n in ('col', 'orm', 'nor')}
        fresh = next((q[9:].split(',') for q in sys.argv if q.startswith('--repair=')), None)
        if fresh is not None:
            keys = [q for q in CHARTS if CHARTS[q][2].alone or q in fresh]
            print('[repair]', *keys)
            b = _bake([], at, ss, keys)
            for q in keys:
                x, y, _, _, t, w, h = at[q]
                w, h = (h, w) if t else (w, h)
                for n in a:
                    a[n][y - 3:y + h + 3, x - 3:x + w + 3] = b[n][y - 3:y + h + 3, x - 3:x + w + 3]
            np.savez_compressed(OUT / f'{sheet}.npz', layout=repr(at), **{n: (v * 65535).astype(np.uint16) for n, v in a.items()})
    else:
        a = {n: np.clip(np.nan_to_num(v), 0, 1) for n, v in _bake(list(sets.values()), at, ss).items()}
        np.savez_compressed(OUT / f'{sheet}.npz', layout=repr(at), **{n: (v * 65535).astype(np.uint16) for n, v in a.items()})
    _clock('bake')
    skin = _skin(a)
    skin.name = 'a'
    for o in list(bpy.data.objects):
        o.hide_render = True
    seen = {}
    for q in kinds:
        obs = {}
        for v in range(q.variants):
            for x in ('', 'x') if q.broken else ('',):
                for l in range(3):
                    o = mesh(f'{q.name}{v}{x}{l}', sets[q.name, v, x, l], at, None, lambda m: skin)
                    while len(o.data.materials) > 1:
                        o.data.materials.pop()
                    o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
                    for n in ('tex', 'met'):
                        o.data.uv_layers.remove(o.data.uv_layers[n])
                    o.data.attributes.remove(o.data.attributes['var'])
                    obs[v, x, l] = o
        k.prop(q.name, {f'v{v}{x}': tuple(obs[v, x, l] for l in range(3)) for v in range(q.variants) for x in (('', 'x') if q.broken else ('',))}, end=q.end, size=q.size, topple=q.topple)
        seen[q.name] = obs
    _clock('files')
    for q in kinds:
        obs, small = seen[q.name], (1200, 500)
        first = [obs[v, '', 0] for v in range(q.variants)]
        shot(LOOK / f'{q.name}-a.jpg', row(q, first), lift=q.lift, size=small, spp=20)
        shot(LOOK / f'{q.name}-b.jpg', first, turn=205, lift=q.lift + 6, size=small, spp=20)
        if q.broken:
            shot(LOOK / f'{q.name}-x.jpg', row(q, [obs[v, 'x', 0] for v in range(q.variants)]), lift=q.lift + 8, size=small, spp=20)
        shot(LOOK / f'{q.name}-l.jpg', row(q, [obs[0, '', l] for l in range(3)]), lift=q.lift, size=small, spp=20)
    _clock('pictures')
