"""Helpers for Blender scripts that make game models. Blender frame: +Z up, front of a prop = -Y, metres. The exporter turns that into the game's +Y up, front +Z."""
import json
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'public' / 'assets'
ENV = Path(__file__).resolve().parents[2] / 'art/_work/library/out/env'


def argv():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def only(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def apply(ob, location=False):
    only(ob)
    bpy.ops.object.transform_apply(location=location, rotation=True, scale=True)
    return ob


def tris(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def load(path):
    """Imports a GLB and returns its mesh objects, transforms applied, parents gone."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=False)
    new = [o for o in bpy.data.objects if o not in before]
    obs = [o for o in new if o.type == 'MESH']
    for o in obs:
        m = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = m
        apply(o)
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    return obs


def image(path, data=False):
    im = bpy.data.images.load(str(path), check_existing=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return im


def env_material(slot):
    """The finished texture set behind a material slot of Art/out/env, with the occlusion of the vertex colours on it."""
    d = ENV / '_textures' / slot
    s = json.loads((d / 'set.json').read_text())
    m = bpy.data.materials.new(slot)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = lambda k, data: _tex(t, image(d / s['maps'][k], data))
    col = tex('BaseColor', False)
    vc = t.nodes.new('ShaderNodeVertexColor')
    sep = t.nodes.new('ShaderNodeSeparateColor')
    mul = t.nodes.new('ShaderNodeMix')
    mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
    mul.inputs[0].default_value = 1
    grey = t.nodes.new('ShaderNodeCombineColor')
    t.links.new(vc.outputs[0], sep.inputs[0])
    for i in range(3):
        t.links.new(sep.outputs[0], grey.inputs[i])
    t.links.new(col.outputs[0], mul.inputs[6])
    t.links.new(grey.outputs[0], mul.inputs[7])
    t.links.new(mul.outputs[2], b.inputs['Base Color'])
    orm = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(tex('ORM', True).outputs[0], orm.inputs[0])
    t.links.new(orm.outputs[1], b.inputs['Roughness'])
    t.links.new(orm.outputs[2], b.inputs['Metallic'])
    n = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(tex('Normal', True).outputs[0], n.inputs[0])
    flip = t.nodes.new('ShaderNodeMath')
    flip.operation = 'SUBTRACT'
    flip.inputs[0].default_value = 1
    t.links.new(n.outputs[1], flip.inputs[1])
    gl = t.nodes.new('ShaderNodeCombineColor')
    t.links.new(n.outputs[0], gl.inputs[0])
    t.links.new(flip.outputs[0], gl.inputs[1])
    t.links.new(n.outputs[2], gl.inputs[2])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(gl.outputs[0], nm.inputs['Color'])
    t.links.new(nm.outputs[0], b.inputs['Normal'])
    return m


def _tex(tree, im):
    n = tree.nodes.new('ShaderNodeTexImage')
    n.image = im
    return n


_env = {}


def grey(ob):
    """Keeps only the occlusion (red) of the parked project's vertex colours, as a plain grey the game can multiply."""
    ca = ob.data.color_attributes[0]
    a = np.empty(len(ca.data) * 4, np.float32)
    ca.data.foreach_get('color', a)
    a = a.reshape(-1, 4)
    a[:, 1], a[:, 2], a[:, 3] = a[:, 0], a[:, 0], 1
    ca.data.foreach_set('color', a.ravel())


def env(file, raw=False):
    """A finished model of the parked project, e.g. env('crate/crate_0'), textured and turned so its front looks at -Y. raw keeps its coded vertex colours."""
    obs = load(ENV / f'{file}.glb')
    for o in obs:
        if not raw:
            grey(o)
        o.matrix_world = Matrix.Rotation(-math.pi / 2, 4, 'Z') @ o.matrix_world
        apply(o, True)
        for s in o.material_slots:
            k = s.material.name.split('.')[0]
            if k not in _env:
                _env[k] = env_material(k)
            s.material = _env[k]
    return obs


def join(obs, name):
    only(*obs)
    if len(obs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def copy(ob, name):
    o = ob.copy()
    o.data = ob.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    return o


def modifier(ob, kind, **props):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in props.items():
        setattr(m, k, v)
    only(ob)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def weld(ob, d=0.0005):
    return modifier(ob, 'WELD', merge_threshold=d)


def smooth(ob, angle=40):
    """Drops imported normals, which are wrong as soon as the mesh changes, and shades by angle."""
    if ob.data.has_custom_normals:
        only(ob)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    ob.data.polygons.foreach_set('use_smooth', np.ones(len(ob.data.polygons), bool))
    ob.data.set_sharp_from_angle(angle=math.radians(angle))
    return ob


def decimate(ob, target, flat_deg=0, angle=40):
    """Fewer triangles by first merging flat areas (flat_deg > 0), then collapsing edges."""
    if flat_deg:
        modifier(ob, 'DECIMATE', decimate_type='DISSOLVE', angle_limit=math.radians(flat_deg))
        modifier(ob, 'TRIANGULATE')
    n = tris(ob)
    if n > target:
        modifier(ob, 'DECIMATE', ratio=target / n)
    return smooth(ob, angle)


def lods(ob, counts, flat_deg=0):
    """[ob_lod0, ob_lod1, ...]; ob itself is renamed to the first one."""
    name, out = ob.name, []
    for i, n in enumerate(counts):
        o = copy(ob, f'{name}_lod{i}')
        out.append(decimate(o, n, flat_deg if i == 0 else 0))
    bpy.data.objects.remove(ob)
    return out


def cycles(samples=16):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    p = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = kind
            p.refresh_devices()
            for d in p.devices:
                d.use = d.type == kind
            s.cycles.device = 'GPU'
            return s
        except TypeError:
            continue
    return s


def unwrap(ob, margin=0.004, angle=66):
    """Replaces the UVs by one atlas without overlaps."""
    while ob.data.uv_layers:
        ob.data.uv_layers.remove(ob.data.uv_layers[0])
    ob.data.uv_layers.new(name='UVMap')
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.6)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def _emit(mat, socket):
    """Rewires a Principled material to glow with one of its inputs, returns the undo."""
    t = mat.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    e = t.nodes.new('ShaderNodeEmission')
    s = b.inputs[socket]
    if s.is_linked:
        t.links.new(s.links[0].from_socket, e.inputs[0])
    else:
        v = s.default_value
        e.inputs[0].default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
    t.links.new(e.outputs[0], out.inputs[0])

    def undo():
        t.links.new(b.outputs[0], out.inputs[0])
        t.nodes.remove(e)
    return undo


def _pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def bake(high, low, size=1024, cage=0.03, ao=True, name=None):
    """Bakes the look of `high` (list of objects) onto the unwrapped `low` and gives it one material: colour, normal, ORM."""
    s, name = cycles(8), name or low.name
    s.render.bake.margin = max(4, size // 128)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    t = mat.node_tree
    low.data.materials.clear()
    low.data.materials.append(mat)
    while low.data.color_attributes:
        low.data.color_attributes.remove(low.data.color_attributes[0])
    node = t.nodes.new('ShaderNodeTexImage')
    t.nodes.active = node

    def run(kind, data, samples=8, **kw):
        im = bpy.data.images.new(f'{name}_{kind}_{data}', size, size, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        node.image = im
        s.cycles.samples = samples
        only(low, *high)
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=cage, max_ray_distance=cage * 2, **kw)
        return im

    def glow(socket, data):
        mats = {m for o in high for m in o.data.materials if m}
        undo = [_emit(m, socket) for m in mats]
        im = run('EMIT', data)
        for u in undo:
            u()
        im.name = f'{name}_{socket}'
        return im
    col, nor = glow('Base Color', False), run('NORMAL', True)
    ro, me = glow('Roughness', True), glow('Metallic', True)
    occ = run('AO', True, 48) if ao else None
    orm = bpy.data.images.new(f'{name}_orm', size, size, alpha=False)
    orm.colorspace_settings.name = 'Non-Color'
    a = np.ones((size, size, 4), np.float32)
    if occ:
        a[..., 0] = _pixels(occ)[..., 0]
    a[..., 1], a[..., 2] = _pixels(ro)[..., 0], _pixels(me)[..., 0]
    orm.pixels.foreach_set(a.ravel())
    orm.update()
    surface(mat, col, nor, orm)
    for im in (ro, me, occ):
        if im:
            bpy.data.images.remove(im)
    return mat


def surface(mat, col, nor=None, orm=None, alpha=False):
    """Principled material the glTF exporter understands, from images. Normal maps are OpenGL (green up)."""
    mat.use_nodes = True
    t = mat.node_tree
    t.nodes.clear()
    b, out = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial')
    t.links.new(b.outputs[0], out.inputs[0])
    c = _tex(t, col)
    t.links.new(c.outputs[0], b.inputs['Base Color'])
    if alpha:
        t.links.new(c.outputs[1], b.inputs['Alpha'])
    if nor:
        nm = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(_tex(t, nor).outputs[0], nm.inputs['Color'])
        t.links.new(nm.outputs[0], b.inputs['Normal'])
    if orm:
        sep = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(_tex(t, orm).outputs[0], sep.inputs[0])
        t.links.new(sep.outputs[1], b.inputs['Roughness'])
        t.links.new(sep.outputs[2], b.inputs['Metallic'])
    else:
        b.inputs['Roughness'].default_value = 0.85
    return mat


def export(path, obs, quality=82, pictures=True, tangents=False):
    """One GLB with the given objects as nodes. Run tools/blender/pack.mjs on it afterwards."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    for o in obs:
        apply(o)
        o.data.validate()
    only(*obs)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_skins=False, export_morph=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=tangents, export_image_format='WEBP' if pictures else 'NONE', export_image_quality=quality)
    print('exported', path, [(o.name, tris(o)) for o in obs][:20])


def preview(path, obs, size=900, turn=35, lift=18):
    """A quick lit picture of the objects and nothing else, for your own eyes."""
    s = cycles(48)
    bpy.context.view_layer.update()
    rest = [o for o in s.objects if o.type == 'MESH' and o not in obs and not o.hide_render]
    for o in rest:
        o.hide_render = True
    s.cycles.use_denoising = True
    s.render.film_transparent = False
    s.render.resolution_x, s.render.resolution_y = size, size
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.52, 0.68, 1)
    pts = np.concatenate([np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices]) for o in obs])
    lo, hi = pts.min(0), pts.max(0)
    mid, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2
    a, e = math.radians(turn), math.radians(lift)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 60
    d = r / math.sin(cam.data.angle / 2) * 1.02
    cam.location = (mid[0] + d * math.sin(a) * math.cos(e), mid[1] - d * math.cos(a) * math.cos(e), mid[2] + d * math.sin(e))
    cam.rotation_euler = (math.pi / 2 - e, 0, a)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.6, 0.01
    sun.rotation_euler = (math.radians(48), 0, math.radians(turn + 50))
    for o in (cam, sun):
        s.collection.objects.link(o)
    s.camera = cam
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in (cam, sun):
        bpy.data.objects.remove(o)
    for o in rest:
        o.hide_render = False


PROPS = ASSETS / 'props'
_PACK_SHEET = """
import os, sys
import numpy as np
from PIL import Image
a = np.load(sys.argv[1])
Image.fromarray(a[::-1], 'RGBA').save(sys.argv[2] + '.part', 'WEBP', quality=int(sys.argv[3]), alpha_quality=70, method=6, exact=True)
os.replace(sys.argv[2] + '.part', sys.argv[2])
"""


def _run(*args):
    r = subprocess.run([str(a) for a in args], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f'{args[0]}: {r.stdout[-1500:]}{r.stderr[-1500:]}')
    return r.stdout.strip()


def _grey(x, size):
    if hasattr(x, 'pixels'):
        return _pixels(x)[..., 0]
    return np.broadcast_to(np.asarray(x, np.float32), (size, size))


def sheets(kind, color, normal, rough=0.8, metal=0.0, occ=1.0, letter='a', quality=80, out=None):
    """Writes the two pictures of a kind. `color` (sRGB) and `normal` (OpenGL) are Blender images; the others images, arrays (bottom row first) or numbers."""
    out, size = Path(out or PROPS), color.size[0]
    out.mkdir(parents=True, exist_ok=True)
    c, n, name = _pixels(color).copy(), _pixels(normal).copy(), kind if letter == 'a' else f'{kind}_{letter}'
    c[..., 3] = _grey(rough, size)
    n[..., 2], n[..., 3] = _grey(metal, size), _grey(occ, size)
    with tempfile.TemporaryDirectory() as d:
        for px, file in ((c, f'{name}.webp'), (n, f'{name}_n.webp')):
            np.save(f'{d}/a.npy', (np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8))
            _run(shutil.which('python'), '-c', _PACK_SHEET, f'{d}/a.npy', out / file, quality)
            print('sheet', file, (out / file).stat().st_size // 1024, 'KB')


def atlas(lows, margin=0.004, angle=66):
    """One UV layout without overlaps for several objects that share a sheet, every surface equally sharp."""
    for o in lows:
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UVMap')
    only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_sheet(pairs, size=1024, cage=0.02, occ_m=0.6, samples=48, wide=None):
    """Bakes several (high objects, low object) pairs that share one layout, see `atlas`. Returns the arguments of `sheets`: color, normal, rough, metal, occ.
    A coarse pass with the cage `wide` (default six times `cage`) goes first: it stays where the rays of the fine one miss, as on the flat facets of a big drum."""
    s = cycles(8)
    s.render.bake.margin = max(4, size // 128)
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = occ_m
    mat = bpy.data.materials.new('bake')
    mat.use_nodes = True
    t = mat.node_tree
    node = t.nodes.new('ShaderNodeTexImage')
    t.nodes.active = node
    for _, low in pairs:
        low.data.materials.clear()
        low.data.materials.append(mat)
    every = {o for high, low in pairs for o in (*high, low)}

    def run(kind, name, data, n, socket=None):
        im = bpy.data.images.new(name, size, size, alpha=False)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        node.image = im
        for i, (high, low) in enumerate(pairs):
            for o in every:
                o.hide_render = o is not low and o not in high
            undo = [_emit(m, socket) for m in {m for o in high for m in o.data.materials if m}] if socket else []
            only(low, *high)
            for turn, (out, rays) in enumerate(((wide or cage * 6, max(4, n // 4)), (cage, n))):
                s.cycles.samples = rays
                bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=out, max_ray_distance=out * 2, use_clear=i == turn == 0)
            for u in undo:
                u()
        return im
    got = dict(color=run('EMIT', 'color', False, 8, 'Base Color'), normal=run('NORMAL', 'normal', True, 8), rough=run('EMIT', 'rough', True, 4, 'Roughness'), metal=run('EMIT', 'metal', True, 4, 'Metallic'), occ=run('AO', 'occ', True, samples))
    for o in every:
        o.hide_render = False
    check_light([low for _, low in pairs], got['occ'])
    return got


def check_light(lows, occ):
    """Stops when a whole side of a model came out dark: its rays began inside the detailed model. The underside may be dark."""
    px, dark = _pixels(occ)[..., 0], []
    size = px.shape[0]
    for o in lows:
        uv, sides = o.data.uv_layers.active.data, {}
        for f in o.data.polygons:
            axis = max(range(3), key=lambda i: abs(f.normal[i]))
            u, v = np.mean([uv[i].uv[:] for i in f.loop_indices], 0) % 1
            sides.setdefault(('-' if f.normal[axis] < 0 else '+') + 'XYZ'[axis], []).append((f.area, px[min(size - 1, int(v * size)), min(size - 1, int(u * size))]))
        dark += [f'{o.name} {k}' for k, v in sides.items() if k != '-Z' and sum(a for a, _ in v) > 0.02 and sum(a * c for a, c in v) / sum(a for a, _ in v) < 0.1]
    if dark:
        raise ValueError(f'black sides after baking: {", ".join(dark)}. Move the low model out to the surface of the detailed one, or use a larger cage')


def _far_apart(a, b):
    """Distance in metres that 98 of 100 points of `a` keep to `b`."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(b, dg)
    d = [tree.find_nearest(v.co)[3] or 0 for v in a.data.vertices]
    return float(np.percentile(d, 98))


def budget(kind):
    """Triangles to aim at for the three steps of a kind. tests/view/props-budget.test.ts fails above three times as many."""
    b = json.loads((ROOT / 'tools/blender/budget.json').read_text('utf-8'))
    return b[next((size for size, kinds in b['kinds'].items() if kind in kinds), 'small')]


def prop(kind, models, tris=None, end=800, sheets=1, size=None, topple=False, out=None, flat_deg=0):
    """Writes public/assets/props/<kind>.glb from {'v0': object, 'v0x': object, ...} and prints the row for baked.ts.
    An object with UVs is brought to the three counts in `tris`, by default all that `budget` allows; a tuple of three objects is taken as it is. Materials must be named a, b, c when there is more than one sheet.
    The distances in the row are where the difference to the next step is a pixel and a half high at 1440p."""
    out = Path(out or PROPS)
    out.mkdir(parents=True, exist_ok=True)
    done, err, most = [], [0.0, 0.0], budget(kind)
    for name, ob in models.items():
        steps = list(ob) if isinstance(ob, (tuple, list)) else [decimate(copy(ob, f'{name}_step{i}'), n, flat_deg if i == 0 else 0) for i, n in enumerate(tris or most)]
        if len(steps) != 3:
            raise ValueError(f'{name}: {len(steps)} steps, three are needed')
        for i, o in enumerate(steps):
            apply(o, True)
            for other in [x for x in bpy.data.objects if x.name == f'{name}_lod{i}' and x is not o]:
                other.name = f'{name}_old{i}'
            o.name = o.data.name = f'{name}_lod{i}'
            modifier(o, 'TRIANGULATE', keep_custom_normals=True)
            if not o.data.uv_layers:
                raise ValueError(f'{o.name}: no UVs')
            if len(o.data.polygons) > 3 * most[i]:
                raise ValueError(f'{o.name}: {len(o.data.polygons)} triangles, the aim is {most[i]} (tools/blender/budget.json)')
        for i in (0, 1):
            err[i] = max(err[i], _far_apart(steps[i], steps[i + 1]))
        done += steps
    with tempfile.TemporaryDirectory() as d:
        export(f'{d}/raw.glb', done, pictures=False, tangents=True)
        print(_run(shutil.which('node'), 'tools/blender/pack.mjs', f'{d}/raw.glb', out / f'{kind}.glb'))
    mid, far = (max(8, round(e * 1200 / 1.5)) for e in err)
    far = min(max(far, mid * 2), round(end * 0.7))
    more = (f', sheets: {json.dumps(sheets)}' if sheets != 1 else '') + (f', size: {json.dumps(size)}' if size else '') + (', topple: true' if topple else '')
    print(f'steps differ by {err[0] * 1000:.0f} and {err[1] * 1000:.0f} mm')
    print(f"ROW  {kind}: {{ variants: {sum(not n.endswith('x') for n in models)}, mid: {mid}, far: {far}, end: {end}{more} }},")
