"""Surfaces of street things: one scan, coloured, painted, worn, rusted, dirtied and grown over by masks that are baked with it."""
import os
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'tools' / 'blender'))
import dpkit as k  # noqa: E402

TEX = Path(os.environ.get('STREET_TEX', Path(__file__).resolve().parents[2] / '_work/street/tex'))


def lin(hexa):
    c = [(hexa >> s & 255) / 255 for s in (16, 8, 0)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


class Mat:
    """base = scan in TEX, tile = its size in metres, turn = its fibres run along the picture's height. Shares from 0 to 1. alone = painted without the shade of what stands around it."""
    base, tile, turn, img = None, 1.0, False, None
    tint, keep, value, sat, spread, contrast = None, 0.3, 1.0, 1.0, 0.14, 1.0
    paint, cover, gloss, paint2 = None, 0.85, 0.5, None
    edge, edge_w, edge_c = 0.5, 0.006, None
    dirt, dirt_c, dirt_d = 0.5, 0x241c14, 0.12
    foot, foot_c = 0.0, 0x6a5942
    streak, streak_c = 0.0, 0x2a221a
    moss, moss_c = 0.0, 0x4f5a30
    rust, metal, rough, bump, soot = 0.0, 0.0, (0.45, 0.95), 1.0, 0.0
    relief = None
    stamp, stripe = None, None
    alone = False

    def __init__(self, base=None, tile=1.0, **kw):
        self.base, self.tile = base, tile
        for a, b in kw.items():
            if not hasattr(Mat, a):
                raise AttributeError(a)
            setattr(self, a, b)
        self.node = None

    def but(self, **kw):
        m = Mat()
        m.__dict__.update(self.__dict__)
        m.__dict__.update(kw)
        m.node = None
        return m


def ribs(axis, period, depth, lo=None, hi=None, dark=0.35):
    """Waves across `axis` ('u' or 'v' of the chart, metres), only while the other axis lies between lo and hi."""
    def f(N, u, v):
        a, b = (u, v) if axis == 'u' else (v, u)
        h = N.add(0.5, N.mul(N.m2('COSINE', N.mul(a, 6.28318 / period)), 0.5))
        if lo is not None:
            on = N.mul(N.step(b, lo, lo + 0.012), N.step(b, hi, hi - 0.012))
            return N.mul(N.mul(h, on), depth), N.sub(1.0, N.mul(N.mul(N.sub(1.0, h), on), dark))
        return N.mul(h, depth), N.sub(1.0, N.mul(N.sub(1.0, h), dark))
    return f


def bands(axis, at, width, depth, dark=0.3):
    """Raised (or with a negative depth sunk) bands across the chart."""
    def f(N, u, v):
        a = u if axis == 'u' else v
        h, t = 0.0, 1.0
        for x in at:
            d = N.m2('ABSOLUTE', N.sub(a, x))
            on = N.step(d, width * 0.5, width * 0.3)
            h = N.add(h, N.mul(on, depth))
            rim = N.mul(N.step(d, width * 0.75, width * 0.5), N.sub(1.0, on)) if depth > 0 else on
            t = N.mul(t, N.sub(1.0, N.mul(rim, dark)))
        return h, t
    return f


def dots(at, r, depth, dark=0.45):
    """Heads of bolts and nails."""
    def f(N, u, v):
        h, t = 0.0, 1.0
        for x, y in at:
            a, b = N.sub(u, x), N.sub(v, y)
            d = N.m2('SQRT', N.add(N.mul(a, a), N.mul(b, b)))
            on = N.step(d, r, r * 0.6)
            h = N.add(h, N.mul(on, depth))
            t = N.mul(t, N.sub(1.0, N.mul(N.mul(N.step(d, r * 1.7, r), N.sub(1.0, on)), dark)))
            t = N.mul(t, N.sub(1.0, N.mul(on, 0.45)))
        return h, t
    return f


def tiles(axis, step, gap, depth, shift=0.0, other=None, dark=0.6):
    """Joints between slats or stones every `step` metres; `other` = step of the cross joints, moved by half in every second row."""
    def f(N, u, v):
        a, b = (u, v) if axis == 'u' else (v, u)
        q = N.m2('PINGPONG', N.add(a, shift), step / 2)
        cut = N.step(q, gap, gap * 0.4)
        if other:
            row = N.m2('FLOORED_MODULO', N.m2('FLOOR', N.mul(N.add(a, shift + step), 1 / step)), 2.0)
            q2 = N.m2('PINGPONG', N.add(b, N.mul(row, other / 2)), other / 2)
            cut = N.m2('MAXIMUM', cut, N.step(q2, gap, gap * 0.4))
        return N.mul(cut, -depth), N.sub(1.0, N.mul(cut, dark))
    return f


def heap(size, depth, long=1.0, order=0.45, dark=0.75):
    """Round things side by side, `size` metres each and `long` times as long along u: fruit, loaves, sacks, pebbles."""
    def f(N, u, v):
        at = N.n('CombineXYZ', X=N.mul(u, 1 / size / long), Y=N.mul(v, 1 / size), Z=0.0)
        x = N.t.nodes.new('ShaderNodeTexVoronoi')
        x.voronoi_dimensions = '2D'
        N.put(x.inputs['Vector'], at)
        N.put(x.inputs['Scale'], 1.0)
        N.put(x.inputs['Randomness'], order)
        q = N.mul(x.outputs['Distance'], 1 / 0.62)
        h = N.m2('SQRT', N.m2('MAXIMUM', N.sub(1.0, N.mul(q, q)), 0.0))
        each = N.n('RGBToBW', Color=x.outputs['Color'])
        return N.mul(h, depth), N.mul(N.step(h, 0.0, 0.75, 1 - dark, 1.0), N.add(0.72, N.mul(each, 0.56)))
    return f


def both(*fs):
    def f(N, u, v):
        h, t = 0.0, 1.0
        for g in fs:
            a, b = g(N, u, v)
            h, t = N.add(h, a), N.mul(t, b)
        return h, t
    return f


_mean = {}


def mean(name):
    if name not in _mean:
        im = k.image(TEX / f'{name}_c.jpg')
        a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(-1, 4)[::37, :3]
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        _mean[name] = float((a @ [0.2126, 0.7152, 0.0722]).mean())
    return _mean[name]


class Net:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()

    def n(self, kind, out=0, props=None, **ins):
        x = self.t.nodes.new('ShaderNode' + kind)
        for a, b in (props or {}).items():
            setattr(x, a, b)
        for a, b in ins.items():
            self.put(x.inputs[int(a[1:]) if a[0] == 'i' and a[1:].isdigit() else a.replace('_', ' ')], b)
        return x.outputs[out]

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def m2(self, op, a, b=0.0, clamp=False):
        return self.n('Math', props={'operation': op, 'use_clamp': clamp}, i0=a, i1=b)

    def mul(self, a, b):
        return self.m2('MULTIPLY', a, b)

    def add(self, a, b, clamp=False):
        return self.m2('ADD', a, b, clamp)

    def sub(self, a, b):
        return self.m2('SUBTRACT', a, b)

    def step(self, x, lo, hi, a=0.0, b=1.0):
        if lo > hi:
            lo, hi, a, b = hi, lo, b, a
        return self.n('MapRange', props={'interpolation_type': 'SMOOTHSTEP'}, Value=x, From_Min=lo, From_Max=hi, To_Min=a, To_Max=b)

    def mix(self, a, b, f, kind='MIX'):
        x = self.t.nodes.new('ShaderNodeMix')
        x.data_type, x.blend_type = 'RGBA', kind
        for i, v in ((0, f), (6, a), (7, b)):
            self.put(x.inputs[i], v)
        return x.outputs[2]

    def vec(self, op, a, b, out=0):
        return self.n('VectorMath', out, {'operation': op}, i0=a, i1=b)

    def noise(self, vec, scale, detail=4.0, rough=0.55):
        return self.n('TexNoise', props={'normalize': True}, Vector=vec, Scale=scale, Detail=detail, Roughness=rough)

    def img(self, im, uv, scale=1.0):
        x = self.t.nodes.new('ShaderNodeTexImage')
        x.image = im
        self.put(x.inputs[0], uv if scale == 1.0 else self.n('Mapping', Vector=uv, Scale=(scale, scale, scale)))
        return x

    def split(self, v):
        x = self.t.nodes.new('ShaderNodeSeparateXYZ')
        self.t.links.new(v, x.inputs[0])
        return x.outputs


def build(m, name):
    """Blender material with three faces: .show('look' | 'col' | 'orm' | 'nor')."""
    N = Net(name)
    uv = N.n('UVMap', props={'uv_map': 'tex'})
    geo = N.t.nodes.new('ShaderNodeNewGeometry')
    p, nrm = geo.outputs['Position'], geo.outputs['Normal']
    var = N.n('Attribute', 2, {'attribute_name': 'var'})
    px, nx = N.split(p), N.split(nrm)
    big, mid, fine = N.noise(p, 1.7), N.noise(p, 7.0, 5), N.noise(p, 38.0, 4, 0.6)
    if m.img:
        t = N.img(k.image(TEX / m.img), uv)
        col, rough, nor, lum = t.outputs[0], 0.62, nrm, 1.0
        lum = N.mul(N.n('RGBToBW', Color=col), 2.0)
    else:
        c0 = N.img(k.image(TEX / f'{m.base}_c.jpg'), uv).outputs[0]
        lum = N.mul(N.n('RGBToBW', Color=c0), 1 / mean(m.base))
        lum = N.add(1 - m.contrast, N.mul(lum, m.contrast)) if m.contrast != 1 else lum
        col = c0
        if m.tint is not None:
            lit = N.t.nodes.new('ShaderNodeVectorMath')
            lit.operation = 'SCALE'
            lit.inputs[0].default_value = lin(m.tint)[:3]
            N.put(lit.inputs['Scale'], lum)
            col = N.mix(lit.outputs[0], c0, m.keep)
        rough = N.n('MapRange', Value=N.n('RGBToBW', Color=N.img(k.image(TEX / f'{m.base}_r.jpg', True), uv).outputs[0]), From_Min=0.15, From_Max=0.95, To_Min=m.rough[0], To_Max=m.rough[1])
        nor = N.n('NormalMap', props={'uv_map': 'tex'}, Strength=m.bump, Color=N.img(k.image(TEX / f'{m.base}_n.jpg', True), uv).outputs[0])
    if m.value != 1 or m.sat != 1 or m.spread:
        col = N.n('HueSaturation', Hue=N.add(0.5, N.mul(N.sub(var, 0.5), m.spread * 0.08)), Saturation=m.sat, Value=N.mul(m.value, N.add(1, N.mul(N.sub(var, 0.5), 2 * m.spread))), Fac=1.0, Color=col)
    col = N.mix(col, (0.5, 0.5, 0.5, 1), N.step(big, 0.42, 0.70, 0, 0.12), 'OVERLAY')
    lift = None
    if m.relief:
        met = N.split(N.n('UVMap', props={'uv_map': 'met'}))
        lift, tone = m.relief(N, met[0], met[1])
        shade_ = N.t.nodes.new('ShaderNodeVectorMath')
        shade_.operation = 'SCALE'
        N.put(shade_.inputs[0], col)
        N.put(shade_.inputs['Scale'], tone)
        col = shade_.outputs[0]
    if m.stripe:
        second, wide, axis = m.stripe
        met = N.split(N.n('UVMap', props={'uv_map': 'met'}))
        on = N.step(N.m2('PINGPONG', met[axis], wide), wide / 2 - 0.003, wide / 2 + 0.003)
        lit = N.t.nodes.new('ShaderNodeVectorMath')
        lit.operation = 'SCALE'
        lit.inputs[0].default_value = lin(second)[:3]
        N.put(lit.inputs['Scale'], lum)
        col = N.mix(col, lit.outputs[0], on)
    bev = N.n('Bevel', props={'samples': 6}, Radius=m.edge_w)
    turn = N.sub(1.0, N.vec('DOT_PRODUCT', bev, nrm, 1))
    edge = N.mul(N.step(turn, 0.015, 0.16), N.step(N.add(N.mul(mid, 0.6), N.mul(fine, 0.4)), 0.40, 0.56))
    ao = N.n('AmbientOcclusion', 1, {'samples': 10}, Distance=m.dirt_d)
    hide = N.step(ao, 0.88, 0.30)
    metal, height = m.metal, 0.0
    if m.edge:
        worn = lin(m.edge_c) if m.edge_c is not None else N.n('HueSaturation', Hue=0.5, Saturation=0.85, Value=1.75, Fac=1.0, Color=col)
        bare = N.mix(col, worn, N.mul(edge, m.edge))
    else:
        bare = col
    col = bare
    rust = 0.0
    if m.rust:
        r = N.add(N.add(N.mul(mid, 0.55), N.mul(fine, 0.3)), N.add(N.mul(hide, 0.10), N.mul(edge, 0.10)))
        r = N.add(r, N.mul(big, 0.15))
        lo = 0.78 - 0.55 * m.rust
        rust = N.step(r, lo, lo + 0.08)
        flake = N.img(k.image(TEX / 'Rust005_c.jpg'), uv, 1.0).outputs[0]
        flake = N.n('HueSaturation', Hue=0.51, Saturation=0.8, Value=N.add(0.75, N.mul(fine, 0.9)), Fac=1.0, Color=flake)
        halo = N.step(r, lo - 0.07, lo + 0.02)
    if m.paint is not None:
        u = N.add(N.add(N.mul(mid, 0.45), N.mul(big, 0.25)), N.mul(fine, 0.30))
        if not m.img:
            u = N.add(u, N.mul(N.sub(lum, 1.0), 0.10))
        c = 0.5 + (0.5 - m.cover) * 0.42
        on = N.mul(N.step(u, c - 0.018, c + 0.018), N.sub(1.0, N.mul(edge, min(1, m.edge * 1.25))))
        coat = N.n('HueSaturation', Hue=0.5, Saturation=N.add(0.86, N.mul(big, 0.25)), Value=N.add(0.78, N.mul(N.add(big, mid), 0.22)), Fac=1.0, Color=lin(m.paint))
        if m.paint2 is not None:
            coat = N.mix(lin(m.paint2), coat, N.step(u, c + 0.03, c + 0.05))
        coat = N.mix(coat, N.n('CombineColor', Red=lum, Green=lum, Blue=lum), 0.12, 'MULTIPLY')
        col = N.mix(col, coat, on)
        rough = N.n('Mix', Factor=on, A=rough, B=N.add(m.gloss - 0.1, N.mul(mid, 0.2)))
        metal = N.mul(N.sub(1.0, on), m.metal)
        height = on
    if m.stamp:
        file, x0, y0, w, h, ink = m.stamp
        met = N.n('UVMap', props={'uv_map': 'met'})
        t = N.img(k.image(TEX / f'labels/{file}.png'), N.n('Mapping', Vector=N.n('VectorMath', props={'operation': 'SUBTRACT'}, i0=met, i1=(x0, y0, 0)), Scale=(1 / w, 1 / h, 1)))
        t.extension = 'CLIP'
        dark = N.mul(N.sub(1.0, N.n('RGBToBW', Color=t.outputs[0])), t.outputs[1])
        col = N.mix(col, lin(ink), N.mul(dark, N.step(N.add(N.mul(mid, 0.5), N.mul(fine, 0.5)), 0.34, 0.50, 0.25, 0.92)))
    if m.rust:
        col = N.mix(col, (0.20, 0.085, 0.035, 1), N.mul(halo, 0.45))
        col = N.mix(col, flake, rust)
        rough = N.n('Mix', Factor=rust, A=rough, B=0.88)
        metal = N.mul(metal, N.sub(1.0, rust))
        height = N.add(height, N.mul(rust, N.mul(fine, 0.8)))
    if m.streak:
        side = N.sub(1.0, N.m2('ABSOLUTE', nx[2]))
        run = N.noise(N.n('Mapping', Vector=p, Scale=(16.0, 16.0, 0.8)), 1.0, 5, 0.62)
        col = N.mix(col, lin(m.streak_c), N.mul(N.mul(N.step(run, 0.50, 0.70), side), m.streak))
    if m.dirt:
        d = N.mul(N.mul(hide, N.add(0.55, N.mul(mid, 0.8))), m.dirt)
        col = N.mix(col, lin(m.dirt_c), N.m2('MINIMUM', d, 0.93))
        rough = N.add(rough, N.mul(d, 0.25))
        metal = N.mul(metal, N.sub(1.0, N.m2('MINIMUM', d, 1.0)))
    if m.moss:
        g = N.add(N.add(N.mul(mid, 0.5), N.mul(fine, 0.28)), N.add(N.mul(N.m2('MAXIMUM', nx[2], 0.0), 0.12), N.mul(hide, 0.12)))
        g = N.step(g, 0.66 - 0.36 * m.moss, 0.74 - 0.36 * m.moss)
        green = N.mix(lin(m.moss_c), lin(0x9a9a7c), N.step(N.noise(p, 21, 3), 0.55, 0.64, 0, 0.8))
        green = N.mix(green, (0, 0, 0, 1), N.step(fine, 0.52, 0.35, 0, 0.55))
        col = N.mix(col, green, N.mul(g, 0.85))
        rough = N.n('Mix', Factor=g, A=rough, B=0.95)
        height = N.add(height, N.mul(g, N.add(0.5, fine)))
    if m.soot:
        s = N.step(N.add(N.mul(mid, 0.6), N.mul(big, 0.4)), 0.62 - 0.5 * m.soot, 0.75 - 0.5 * m.soot)
        col = N.mix(col, N.mix((0.012, 0.011, 0.010, 1), (0.05, 0.043, 0.038, 1), N.step(fine, 0.45, 0.65)), s)
        rough = N.n('Mix', Factor=s, A=rough, B=0.92)
    if m.foot:
        f = N.mul(N.n('Math', props={'operation': 'EXPONENT'}, i0=N.mul(px[2], -1 / m.foot)), N.step(N.add(mid, N.mul(fine, 0.4)), 0.45, 0.85))
        f = N.m2('MINIMUM', N.mul(f, 1.5), 0.85)
        col = N.mix(col, lin(m.foot_c), f)
        rough = N.n('Mix', Factor=f, A=rough, B=0.93)
        metal = N.mul(metal, N.sub(1.0, f))
    nor = N.n('VectorMath', props={'operation': 'NORMALIZE'}, i0=N.vec('ADD', nor, N.vec('SUBTRACT', bev, nrm)))
    if lift is not None:
        nor = N.n('Bump', Strength=1.0, Distance=1.0, Height=lift, Normal=nor)
    if not isinstance(height, float):
        nor = N.n('Bump', Strength=0.35, Distance=0.0035, Height=height, Normal=nor)
    shade = N.n('AmbientOcclusion', 1, {'samples': 16}, Distance=0.9)
    orm = N.n('CombineColor', Red=rough, Green=metal, Blue=shade)
    bs = N.t.nodes.new('ShaderNodeBsdfPrincipled')
    for key, v in (('Base Color', col), ('Roughness', rough), ('Metallic', metal), ('Normal', nor)):
        N.put(bs.inputs[key], v)
    e1, e2 = N.n('Emission', Color=col), N.n('Emission', Color=orm)
    out = N.t.nodes.new('ShaderNodeOutputMaterial')
    faces = {'look': bs.outputs[0], 'nor': bs.outputs[0], 'col': e1, 'orm': e2}
    N.show = lambda w: N.t.links.new(faces[w], out.inputs[0])
    N.show('look')
    N.target = N.t.nodes.new('ShaderNodeTexImage')
    return N
