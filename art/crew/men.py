"""The crew for the game: every part twice (beside you, and from a few metres on), fitted to three men, with folds and shade baked.
blender -b --factory-startup -P art/crew/men.py -- <folder with the .npz of cloth.py>     after faces.py; writes public/assets/men"""
import json
import math
import subprocess
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import dress as d
import human as h
from kit import CLOTH, LEATHER, REPEAT, ROOT, S, srgb

OUT = ROOT / 'public/assets/men'
WORK = Path(sys.argv[sys.argv.index('--') + 1])
SKIN, FOLDS = 8, {'jacket': 1, 'blouse': 2, 'trousers': 3}
NEAR = dict(head=2500, hands=1700, jacket=1750, blouse=1900, trousers=1250, helmet_a11=1400, mask_a14=480, jacket_a2=850, vest_b4=850, harness=500, scarf=300, boots_a6=680, wrap=900, scarf_grey=360, boots_black=700, cap_m43=800, headset=560, helmet_m40=900, helmet_m1=650, helmet_ru=1200, helmet_jet=1300, helmet_ah=1300, mask_jet=520, jacket_us=750, padded=750, suit=750, vest_jet=1500)
FAR = dict(head=420, hands=170, jacket=420, blouse=440, trousers=280, helmet_a11=230, mask_a14=70, jacket_a2=110, vest_b4=190, harness=70, scarf=48, boots_a6=150, wrap=170, scarf_grey=48, boots_black=150, cap_m43=170, headset=80, helmet_m40=200, helmet_m1=130, helmet_ru=200, helmet_jet=230, helmet_ah=220, mask_jet=80, jacket_us=110, padded=110, suit=100, vest_jet=220)
SHADE = {'flyer': ('jacket', 'helmet_a11', 'mask_a14', 'jacket_a2', 'vest_b4', 'harness', 'scarf', 'boots_a6'), 'gunner': ('blouse', 'cap_m43', 'headset', 'wrap', 'scarf_grey', 'boots_black'), 'loader': ('blouse', 'helmet_m40', 'wrap', 'scarf_grey'), 'jet': ('blouse', 'suit', 'vest_jet', 'helmet_jet', 'mask_jet'), 'apache': ('blouse', 'suit', 'vest_jet', 'helmet_ah'), 'us': ('blouse', 'jacket_us', 'helmet_m1'), 'ru': ('blouse', 'padded', 'helmet_ru')}
HEAD = ((.630, .145, 1.0, .825), (0, 0, .55, 1))
HANDS = ((.36, 0, .77, .205), (.55, 0, 1, .225))
EYES = ((0, 0, 1, 1), (.56, .26, .80, .50))


def onto(uv, box):
    (a, b, c, e), (x0, y0, x1, y1) = box
    return (x0 + (uv[0] - a) / (c - a) * (x1 - x0), y0 + (uv[1] - b) / (e - b) * (y1 - y0))


def mesh(name, v, f, uv=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(v, float).tolist(), [], [list(q) for q in f])
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', np.array([c for q in uv for c in q], np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def solid(ob, *mods):
    """The object with modifiers applied: (kind, settings), ..."""
    for kind, o in mods:
        m = ob.modifiers.new(kind, kind)
        for k, v in o.items():
            setattr(m, k, v)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = me
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def thin(ob, want, group=None):
    n = tris(ob)
    if n > want:
        o = dict(ratio=want / n, use_collapse_triangulate=True)
        if group:
            o |= dict(vertex_group=group, invert_vertex_group=True, vertex_group_factor=1.)
        solid(ob, ('DECIMATE', o))
    return ob


class Bit:
    """A mesh made of one thing."""
    def __init__(self, ob, kind, tint, smooth=50):
        self.ob, self.kind, self.tint, self.smooth = ob, kind, tint, smooth

    def copy(self, want, group=None):
        ob = self.ob.copy()
        ob.data = self.ob.data.copy()
        bpy.context.scene.collection.objects.link(ob)
        return Bit(thin(ob, want, group), self.kind, self.tint, self.smooth)


def swell(bit, by):
    """The few flat faces of the far shape cut corners, and the head would show through."""
    me = bit.ob.data
    n = [v.normal.copy() for v in me.vertices]
    for v, q in zip(me.vertices, n):
        v.co += q * by
    me.update()


def uncovered(bit, over, reach=.045):
    """Without the faces that lie wholly under something else; under tight layers the light shapes would come through."""
    tree = BVHTree.FromPolygons(over.v.tolist(), [list(f) for f in over.f])
    bm = bmesh.new()
    bm.from_mesh(bit.ob.data)
    gone = [f for f in bm.faces if all(tree.ray_cast(c + f.normal * .0005, f.normal, reach)[0] is not None for c in (f.calc_center_median(), *(v.co.lerp(f.calc_center_median(), .06) for v in f.verts)))]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(bit.ob.data)
    bm.free()


def weld(ob, dist=1e-5):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def bits_of(name, part):
    """A part of the kit, one mesh for each stuff it is made of."""
    out = []
    for key in dict.fromkeys((m.layer, m.hex) for m in part.mat):
        ix = [i for i, m in enumerate(part.mat) if (m.layer, m.hex) == key]
        used = sorted({q for i in ix for q in part.f[i]})
        to = {q: i for i, q in enumerate(used)}
        ob = mesh(name, part.v[used], [[to[q] for q in part.f[i]] for i in ix], [part.uv[i] for i in ix])
        out.append(Bit(weld(ob), (key[0], 1), key[1], 62 if key[0] == 1 else 75))
    return out


def head_bit(body, near):
    """Head and neck of a man; the neck goes on down into the collar."""
    b = body.base
    fs = d.head_faces(body)
    used = sorted({a for q in fs for a, _ in q})
    to = {a: i for i, a in enumerate(used)}
    v = [body.v[a] for a in used]
    f = [[to[a] for a, _ in q] for q in fs]
    uv = [[onto(b.vt[t], HEAD) for _, t in q] for q in fs]
    from collections import Counter
    n = Counter(tuple(sorted((q[i], q[(i + 1) % 4]))) for q in f for i in range(4))
    at = {}
    for q, t in zip(list(f), list(uv)):
        for i in range(4):
            a, c = q[i], q[(i + 1) % 4]
            if n[tuple(sorted((a, c)))] == 1 and max(k < len(used) and body.w[used[k], h.AT['head']] for k in (a, c)) < .35:
                for k in (a, c):
                    if k not in at:
                        o = np.array((v[k][0], 0, v[k][2] - body.joint('neck_01')[2]))
                        at[k] = len(v)
                        v.append(v[k] + o / np.linalg.norm(o) * .016 + (0, -.045, 0))
                f.append([c, a, at[a], at[c]])
                uv.append([t[(i + 1) % 4], t[i], t[i], t[(i + 1) % 4]])
    ob = mesh('head', v, f, uv)
    if near:
        solid(ob, ('SUBSURF', dict(levels=1)))
    g = ob.vertex_groups.new(name='face')
    mid = (body.joint('eye_l') + body.joint('eye_r')) / 2 + (0, -.028, .012)
    for q in ob.data.vertices:
        r = np.linalg.norm((np.array(q.co) - mid) * (1, .8, .7))
        g.add([q.index], float(np.clip(1.25 - r / .075, .0, 1)), 'REPLACE')
    return Bit(ob, (SKIN, 1), 0xffffff, 180)


def hands_bit(body, near):
    b = body.base
    fs = d.hand_faces(body, 'l') + d.hand_faces(body, 'r')
    used = sorted({a for q in fs for a, _ in q})
    to = {a: i for i, a in enumerate(used)}
    ob = mesh('hands', body.v[used], [[to[a] for a, _ in q] for q in fs], [[onto(b.vt[t], HANDS) for _, t in q] for q in fs])
    return Bit(solid(ob, ('SUBSURF', dict(levels=1))) if near else ob, (SKIN, 1), 0xffffff, 180)


def eyes_bit(body, near):
    ix, f, vt = d.eyes(body)
    ob = mesh('eyes', body.v[ix], [[a for a, _ in q] for q in f], [[onto(vt[t], EYES) for _, t in q] for q in f])
    if near:
        solid(ob, ('SUBSURF', dict(levels=1)))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    z = body.joint('eye_l')[2]
    bmesh.ops.delete(bm, geom=[x for x in bm.faces if x.calc_center_median().z < z + .001], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return Bit(ob, (SKIN, 1), 0xffffff, 180)


def cloth_bit(name, z, ref):
    v, f = z['v'], [list(dict.fromkeys(q)) for q in z['f'].tolist()]
    return mesh(name, d.tucked(v, ref) if name == 'trousers' else v, f)


def groove(z, name, v, w):
    """Height of the sewing over the smooth cloth: a dent along the seam, the cloth gathered beside it."""
    up = lambda x, wide: np.exp(-(x / wide) ** 2)
    out = np.zeros(len(v))
    col = lambda n: w[:, h.AT[f'{n}_l']] + w[:, h.AT[f'{n}_r']]
    lines = []
    if name == 'trousers':
        r = z
        side = r[:, 2] - .010
        lines = [np.where(np.abs(r[:, 0]) > .10 + np.minimum(0, r[:, 1]) * .02, side, 9)]
    else:
        lines = [(col('upperarm') - .55) * .10, np.where(np.abs(z[:, 0]) > .16, 9, z[:, 1] - .43) if name == 'blouse' else np.full(len(v), 9.)]
        lines.append(np.where((np.abs(z[:, 0]) < .21) & (np.abs(z[:, 0]) > .1), z[:, 2] + .015, 9))
    for l in lines:
        out += -.0020 * up(l, .0016) + .0009 * up(np.abs(l) - .006, .0028)
    return out


def bake_folds(name, z, low, ref):
    """Folds, seams and crumples of the cloth as a map for the light version."""
    sc = bpy.context.scene
    high = cloth_bit(name, z, ref)
    n0 = len(high.data.vertices)
    keep = [high.vertex_groups.new(name=k) for k in ('x', 'y', 'z')]
    rest, w = z['rest'], z['w']
    arm = w[:, h.AT['upperarm_l']] + w[:, h.AT['upperarm_r']]
    a4 = high.vertex_groups.new(name='a')
    for i in range(n0):
        for g, q in zip((*keep, a4), (*(rest[i] * .5 + .5), arm[i])):
            g.add([i], float(np.clip(q, 0, 1)), 'REPLACE')
    me = solid(high, ('SUBSURF', dict(levels=3))).data
    val = np.zeros((len(me.vertices), 4))
    for x in me.vertices:
        for g in x.groups:
            val[x.index, g.group] = g.weight
    r2 = (val[:, :3] - .5) * 2
    w2 = np.zeros((len(r2), len(h.NAMES)))
    w2[:, h.AT['upperarm_l']] = val[:, 3]
    co, no = np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    from mathutils import noise
    q = r2 * (1, 1.5, 1)
    crumple = np.array([noise.noise(Vector(p * 34)) + .55 * noise.noise(Vector(p * 80)) + .8 * noise.noise(Vector((p[0] * 14 + 3, p[1] * 40, p[2] * 14))) for p in q])
    amp = .0011 if name == 'jacket' else .0010
    co += no * (groove(r2, name, co, w2) + amp * crumple)[:, None]
    me.vertices.foreach_set('co', co.ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    m = bpy.data.materials.new('bake')
    t = m.node_tree
    node = t.nodes.new('ShaderNodeTexImage')
    t.nodes.active = node
    low.data.materials.clear()
    low.data.materials.append(m)
    low.data.polygons.foreach_set('use_smooth', [True] * len(low.data.polygons))
    high.data.materials.append(bpy.data.materials.new('h'))
    out = {}
    for o in bpy.data.objects:
        o.hide_render = o not in (high, low)
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    b = sc.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin = True, .014, .035, 8
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = .05
    for kind, samples in (('NORMAL', 4), ('AO', 48)):
        im = bpy.data.images.new(f'{name}{kind}', 1024, 1024, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        node.image = im
        sc.cycles.samples = samples
        bpy.ops.object.bake(type=kind)
        px = np.empty(1024 * 1024 * 4, np.float32)
        im.pixels.foreach_get(px)
        out[kind] = px.reshape(1024, 1024, 4)[::-1]
    bpy.data.objects.remove(high)
    ao = np.clip(out['AO'][..., 0], 0, 1)
    empty = out['NORMAL'][..., 2] < .05
    rgb = np.dstack([np.where(empty, .5, out['NORMAL'][..., 0]), np.where(empty, .5, out['NORMAL'][..., 1]), np.clip(.5 + (ao - ao[~empty].mean()) * .9, 0, 1), np.where(empty, 1, .30 + .70 * ao)])
    np.save(WORK / f'form_{name}.npy', rgb.astype(np.float32))
    print(name, 'folds: slope', np.abs(rgb[..., :2] - .5)[~empty].mean().round(4), 'ao', ao[~empty].mean().round(3))


def unwrap(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.data.uv_layers[0].name = 'uv'


def density(ob):
    """Texture units a metre."""
    me = ob.data
    uv = me.uv_layers[0].data
    a3 = a2 = 0
    for p in me.polygons:
        q = [uv[i].uv for i in p.loop_indices]
        a2 += abs(sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q)))) / 2
        a3 += p.area
    return math.sqrt(a2 / a3)


def corners(bit):
    """Triangles as arrays: place, texture, material; normals come once the part fits its man."""
    me = bit.ob.data
    me.calc_loop_triangles()
    v = np.array([q.co for q in me.vertices], float)
    lt = np.array([t.loops for t in me.loop_triangles])
    vi = np.array([l.vertex_index for l in me.loops])
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', uv)
    return v, vi[lt], uv.reshape(-1, 2)[lt]


def normals(v, tri, angle):
    """One normal for each corner: faces that meet at less than `angle` share it."""
    p = v[tri]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    u = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-15)
    out = np.zeros((len(tri), 3, 3))
    _, key = np.unique(np.round(v * 20000).astype(np.int64), axis=0, return_inverse=True)
    key = key.ravel()[tri]
    order = np.argsort(key.ravel(), kind='stable')
    k = key.ravel()[order]
    cut = np.flatnonzero(np.r_[True, k[1:] != k[:-1], True])
    limit = math.cos(math.radians(angle))
    for a, b in zip(cut, cut[1:]):
        c = order[a:b]
        f, s = c // 3, c % 3
        same = u[f] @ u[f].T > limit if angle < 170 else np.ones((len(f), len(f)), bool)
        out[f, s] = same @ n[f]
    l = np.linalg.norm(out, axis=2, keepdims=True)
    return np.where(l > 1e-15, out / np.maximum(l, 1e-15), u[:, None])


_dirs = None


def shade(points, nor, tree, reach=.35, rays=40):
    """How open a corner is to the sky around it."""
    global _dirs
    if _dirs is None:
        rng = np.random.default_rng(5)
        q = rng.standard_normal((rays, 3))
        _dirs = q / np.linalg.norm(q, axis=1, keepdims=True)
    out = np.empty(len(points))
    for i, (p, n) in enumerate(zip(points, nor)):
        s = _dirs + n
        s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-6)
        o = Vector(p + n * .0025)
        out[i] = np.mean([1 if tree.ray_cast(o, Vector(q), reach)[0] is None else 0 for q in s])
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'OPTIX'
    pr.get_devices()
    for x in pr.devices:
        x.use = x.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    base = h.Base()
    ref, coat, gear = d.reference(base, WORK)
    bodies = {n: ref if n == d.REF else d.Body(base, n) for n in h.MEN}
    fits = {n: d.Fit(ref, b) for n, b in bodies.items()}
    parts = {}
    tint = {'jacket': (LEATHER, 0x49362a), 'blouse': (CLOTH, 0x5b6154), 'trousers': (CLOTH, 0x5f5a45)}
    for name, z in coat.items():
        low = cloth_bit(name, z, ref)
        thin(low, NEAR[name])
        solid(low, ('TRIANGULATE', {}))
        unwrap(low)
        bake_folds(name, z, low, ref)
        layer, colour = tint[name]
        rep = 1 / density(low) / REPEAT[layer]
        near = Bit(low, (layer + 16 * FOLDS[name], rep), colour, 180)
        parts[name] = ([near], [near.copy(FAR[name])], False)
    for name, (p, rigid) in gear.items():
        fine = bits_of(name, p)
        total = sum(tris(b.ob) for b in fine)
        lods = []
        for want in (NEAR[name], FAR[name]):
            few = [tris(b.ob) ** .75 for b in fine]
            lods.append([b.copy(max(8, tris(b.ob) * min(1, want / total) if want == FAR[name] else want * k / sum(few))) for b, k in zip(fine, few)])
        if name.startswith('helmet'):
            for b in lods[1]:
                swell(b, .0045)
        parts[name] = (*lods, rigid)
    for name in ('jacket', 'jacket_a2'):
        for bits in parts[name][:2]:
            for b in bits:
                uncovered(b, gear['vest_b4'][0])
    out = {}
    for man, body in bodies.items():
        for lod in (0, 1):
            head = head_bit(body, lod == 0).copy((NEAR, FAR)[lod]['head'], 'face')
            hands = hands_bit(body, lod == 0).copy((NEAR, FAR)[lod]['hands'])
            eyes = eyes_bit(body, lod == 0)
            for name, bits, rule in (('head', [head, eyes], None), ('hands', [hands], None)):
                out[(name, man, lod)] = [collect(b, fits[man], None, man) for b in bits]
        for name, (near, far, rigid) in parts.items():
            for lod, bits in enumerate((near, far)):
                out[(name, man, lod)] = [collect(b, fits[man], rigid, man) for b in bits]
    done = set()
    for man in bodies:
        for lod in (0, 1):
            for outfit, worn in SHADE.items():
                names = ('head', 'hands', 'trousers', *worn)
                vs, fs, k = [], [], 0
                for n in names:
                    for a in out[(n, man, 0)]:
                        vs.append(a['v'])
                        fs.append(a['tri'] + k)
                        k += len(a['v'])
                tree = BVHTree.FromPolygons(np.vstack(vs).tolist(), np.vstack(fs).tolist())
                for n in names:
                    if (n, man, lod) in done:
                        continue
                    done.add((n, man, lod))
                    for a in out[(n, man, lod)]:
                        p, m = a['v'][a['tri']].reshape(-1, 3), a['nor'].reshape(-1, 3)
                        key, ix = np.unique(np.round(np.hstack([p * 5000, m * 8])).astype(np.int64), axis=0, return_index=True)[:2]
                        inv = np.unique(np.round(np.hstack([p * 5000, m * 8])).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
                        a['ao'] = shade(p[ix], m[ix], tree)[inv].reshape(-1, 3)
    write(out, bodies)


def collect(bit, fit, rigid, man):
    v, tri, uv = corners(bit)
    if rigid is None:
        near = fit.kdb if hasattr(fit, 'kdb') else tree_of(fit)
        fit.kdb = near
        w = np.zeros((len(v), len(h.NAMES)))
        for i, p in enumerate(v):
            q = near.find_n(Vector(p), 4)
            k = np.array([1 / (x + 1e-5) for _, _, x in q])
            w[i] = (k / k.sum()) @ fit.w[[j for _, j, _ in q]]
        if bit.ob.name.startswith('eyes'):
            w[:] = 0
            w[v[:, 0] > 0, h.AT['eye_l']] = 1
            w[v[:, 0] <= 0, h.AT['eye_r']] = 1
    elif rigid:
        v, w = fit.stiff(v, ['head'], rigid)
    else:
        v, w = fit.move(v)
        w = without_face(w)
    kind = bit.kind if bit.kind[0] != SKIN else (SKIN + list(h.MEN).index(man), 1)
    return dict(v=v, tri=tri, uv=uv, w=w, nor=normals(v, tri, bit.smooth), kind=kind, tint=bit.tint, ao=np.ones(tri.shape))


def without_face(w):
    for n in ('eye_l', 'eye_r', 'lid_l', 'lid_r'):
        w[:, h.AT['head']] += w[:, h.AT[n]]
        w[:, h.AT[n]] = 0
    return w


def tree_of(fit):
    from mathutils.kdtree import KDTree
    kd = KDTree(len(fit.b))
    for i, p in enumerate(fit.b):
        kd.insert(p, i)
    kd.balance()
    return kd


def write(out, bodies):
    """GLB with place, normal, uv, kind (stuff and fold sheet, repeats), tint with the root of the shade, and four bones with their shares as two more colours."""
    views, acc, nodes, meshes, blob = [], [], [], [], b''

    def put(a, ctype, kind, target, **more):
        nonlocal blob
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob += a.tobytes() + b'\0' * (-a.nbytes % 4)
        acc.append(dict(bufferView=len(views) - 1, componentType=ctype, count=len(a), type=kind, **more))
        return len(acc) - 1
    count = {}
    for (name, man, lod), bits in out.items():
        rows, faces, k = [], [], 0
        for a in bits:
            t = a['tri'].reshape(-1)
            w = a['w'][t]
            ix = np.argsort(-w, 1)[:, :4]
            s = np.take_along_axis(w, ix, 1)
            s[s < .02] = 0
            s /= s.sum(1, keepdims=True)
            ix = np.where(s > 0, ix, 0)
            c = np.array(srgb(a['tint']))
            g = np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
            n = len(t)
            r = np.hstack([np.round(a['v'][t] * 20000) / 20000, np.round(a['nor'].reshape(-1, 3) * 100) / 100, np.round(a['uv'].reshape(-1, 2) * 4096) / 4096, np.tile(a['kind'], (n, 1)), np.tile(g, (n, 1)), np.sqrt(np.clip(a['ao'].reshape(-1, 1), 0, 1)), ix / 255, np.round(s * 255) / 255]).astype(np.float32)
            rows.append(r)
            faces.append(np.arange(n) + k)
            k += n
        u, inv = np.unique(np.vstack(rows), axis=0, return_inverse=True)
        tri = inv.ravel()[np.concatenate(faces)].reshape(-1, 3).astype(np.uint32)
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        count[(name, man, lod)] = len(tri)
        at = dict(POSITION=put(u[:, :3].copy(), 5126, 'VEC3', 34962, min=u[:, :3].min(0).tolist(), max=u[:, :3].max(0).tolist()), NORMAL=put(u[:, 3:6].copy(), 5126, 'VEC3', 34962), TEXCOORD_0=put(u[:, 6:8].copy(), 5126, 'VEC2', 34962), TEXCOORD_1=put(u[:, 8:10].copy(), 5126, 'VEC2', 34962))
        at |= {f'COLOR_{i}': put(u[:, 10 + i * 4:14 + i * 4].copy(), 5126, 'VEC4', 34962) for i in range(3)}
        meshes.append(dict(name=f'{name}.{man}_lod{lod}', primitives=[dict(attributes=at, indices=put(tri.reshape(-1), 5125, 'SCALAR', 34963))]))
        nodes.append(dict(name=f'{name}.{man}_lod{lod}', mesh=len(meshes) - 1))
    for lod in (0, 1):
        print('near' if lod == 0 else 'far', {n: count[(n, m, l)] for n, m, l in count if m == d.REF and l == lod})
        for o, worn in SHADE.items():
            print(o, sum(count[(n, d.REF, lod)] for n in ('head', 'hands', 'trousers', *worn)))
    doc = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode()
    doc += b' ' * (-len(doc) % 4)
    head = lambda *a: b''.join(int(x).to_bytes(4, 'little') for x in a)
    raw = WORK / 'men.raw.glb'
    raw.write_bytes(head(0x46546c67, 2, 28 + len(doc) + len(blob), len(doc), 0x4e4f534a) + doc + head(len(blob), 0x4e4942) + blob)
    r = subprocess.run(['node', str(ROOT / 'tools/blender/pack.mjs'), str(raw), str(OUT / 'men.glb')], capture_output=True, text=True, cwd=ROOT)
    print(r.stdout[-300:], r.stderr)
    if r.returncode:
        raise SystemExit('pack.mjs failed')
    bones = dict(names=h.NAMES, up=h.UP, men={n: np.round(b.pose.p, 4).tolist() for n, b in bodies.items()})
    (OUT / 'men.json').write_text(json.dumps(bones, separators=(',', ':')))


main()
