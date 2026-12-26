"""Pieces of houses, modelled in full and laid out on a sheet that is looked at from the front (+Z). Only the pictures and the place of each piece go into the game, which puts them on a few flat faces."""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SETS = Path(__file__).resolve().parents[1] / '_work/library/out/env/_textures'
SIZE = 1024
TINT, PLAIN, GLASS = 1.0, 0.5, 0.0


def lin(h):
    return tuple(((v / 255 / 12.92) if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in ((h >> 16) & 255, (h >> 8) & 255, h & 255))


class N:
    """Short hand for building shader trees."""

    def __init__(self, tree):
        self.t = tree

    def new(self, kind, **props):
        n = self.t.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if hasattr(v, 'links'):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v if not isinstance(v, tuple) or len(v) != 3 or len(sock.default_value) == 3 else (*v, 1)

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.new('Math', operation=op, use_clamp=clamp)
        for s, v in zip(n.inputs, (a, b, c)):
            self.put(s, v)
        return n.outputs[0]

    def mix(self, f, a, b, mode='MIX'):
        n = self.new('Mix', data_type='RGBA', blend_type=mode)
        self.put(n.inputs[0], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def step(self, x, lo, hi):
        n = self.new('MapRange', interpolation_type='SMOOTHSTEP')
        for s, v in zip(n.inputs, (x, lo, hi, 0.0, 1.0)):
            self.put(s, v)
        return n.outputs[0]

    def noise(self, scale, detail=4.0, rough=0.55, vec=None, stretch=None):
        n = self.new('TexNoise')
        g = self.new('NewGeometry').outputs['Position'] if vec is None else vec
        if stretch:
            m = self.new('VectorMath', operation='MULTIPLY')
            self.put(m.inputs[0], g)
            m.inputs[1].default_value = stretch
            g = m.outputs[0]
        self.put(n.inputs['Vector'], g)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        return n.outputs[0]


_mats = {}


def _tex(n, name, key, uv, data):
    d = SETS / name
    s = json.loads((d / 'set.json').read_text())
    im = bpy.data.images.load(str(d / s['maps'][key]), check_existing=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    t = n.new('TexImage', image=im)
    n.put(t.inputs['Vector'], uv)
    return t.outputs[0], s['tile_m']


def mat(name, base=None, tint=(1, 1, 1), mask=PLAIN, chip=0.0, under=None, grime=0.5, rough=None, bump=1.0, sat=1.0, flat=None, grain=None, scale=1.0, worn=0.0, film=False, streak=0.0):
    """A surface that writes its colour, normal, roughness and tint mask instead of being lit. `chip` = share of the coat that is gone and shows `under`."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    n = N(t)
    uvn = n.new('UVMap', uv_map='UVMap').outputs[0]

    def read(s):
        tile = json.loads((SETS / s / 'set.json').read_text())['tile_m'] * scale
        k = n.new('VectorMath', operation='SCALE')
        n.put(k.inputs[0], uvn)
        k.inputs['Scale'].default_value = 1 / tile
        col, orm, nor = _tex(n, s, 'BaseColor', k.outputs[0], False)[0], _tex(n, s, 'ORM', k.outputs[0], True)[0], _tex(n, s, 'Normal', k.outputs[0], True)[0]
        so, sn = n.new('SeparateColor'), n.new('SeparateColor')
        n.put(so.inputs[0], orm)
        n.put(sn.inputs[0], nor)
        c = n.new('CombineColor')
        n.put(c.inputs[0], sn.outputs[0])
        n.put(c.inputs[1], n.math('SUBTRACT', 1.0, sn.outputs[1]))
        n.put(c.inputs[2], sn.outputs[2])
        hsv = n.new('HueSaturation')
        hsv.inputs['Saturation'].default_value = sat
        n.put(hsv.inputs['Color'], col)
        return hsv.outputs[0], so.outputs[1], c.outputs[0]

    ao = n.new('AmbientOcclusion', samples=12, only_local=False)
    ao.inputs['Distance'].default_value = 0.09
    near = n.new('AmbientOcclusion', samples=8)
    near.inputs['Distance'].default_value = 0.02
    bevel = n.new('Bevel', samples=8)
    bevel.inputs['Radius'].default_value = 0.006
    dot = n.new('VectorMath', operation='DOT_PRODUCT')
    n.put(dot.inputs[0], bevel.outputs[0])
    n.put(dot.inputs[1], n.new('NewGeometry').outputs['Normal'])
    edge = n.step(n.math('SUBTRACT', 1.0, dot.outputs['Value']), 0.004, 0.09)
    rnd = n.new('ObjectInfo').outputs['Random']
    if base:
        col, ro, nor = read(base)
    else:
        col, ro, nor = flat, 0.6, read(grain)[2] if grain else None
    col = n.mix(1.0, col, tuple(tint), 'MULTIPLY')
    col = n.mix(1.0, col, n.mix(rnd, (0.86, 0.86, 0.86), (1.1, 1.1, 1.1)), 'MULTIPLY')
    r = ro if rough is None else rough
    a = mask
    if chip > 0 or worn > 0:
        f = n.math('ADD', n.math('MULTIPLY', n.noise(9, 6, 0.65, uvn, (1.0, 0.32, 1.0)), 0.8), n.math('MULTIPLY', n.noise(46, 3, 0.6, uvn, (1.0, 0.3, 1.0)), 0.2))
        f = n.math('ADD', f, n.math('MULTIPLY', edge, 0.12 + worn * 0.3))
        cut = 0.72 - chip * 0.5
        gone = n.step(f, cut, cut + 0.012)
        rim = n.math('MULTIPLY', n.step(f, cut - 0.03, cut), n.math('SUBTRACT', 1.0, gone))
        uc, ur, un = read(under) if under else (n.mix(0.45, col, (0.03, 0.025, 0.02)), 0.8, nor)
        col = n.mix(rim, col, n.mix(1.0, col, (0.72, 0.68, 0.62), 'MULTIPLY'))
        col, r = n.mix(gone, col, uc), n.math('ADD', n.math('MULTIPLY', r, n.math('SUBTRACT', 1.0, gone)), n.math('MULTIPLY', ur, gone))
        if under:
            a = n.math('ADD', n.math('MULTIPLY', mask, n.math('SUBTRACT', 1.0, gone)), n.math('MULTIPLY', PLAIN, gone))
        if nor is not None and un is not None:
            nor = n.mix(gone, n.mix(0.7, nor, (0.5, 0.5, 1.0)), un)
    if streak > 0:
        s = n.step(n.noise(7, 5, 0.6, None, (6.0, 0.7, 1.0)), 0.5, 0.78)
        col = n.mix(n.math('MULTIPLY', s, streak), col, n.mix(1.0, col, (0.42, 0.36, 0.28), 'MULTIPLY'))
    dirt = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', ao.outputs[1], near.outputs[1])), n.math('ADD', 0.55, n.math('MULTIPLY', n.noise(24, 4), 0.9)), clamp=True)
    if not film:
        col = n.mix(n.math('MULTIPLY', dirt, grime), col, (0.045, 0.036, 0.026))
        col = n.mix(1.0, col, n.mix(ao.outputs[1], (0.34, 0.33, 0.32), (1, 1, 1)), 'MULTIPLY')
        r = n.math('ADD', r, n.math('MULTIPLY', dirt, 0.25), clamp=True)
    else:
        haze = n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, ao.outputs[1]), 0.8), n.math('MULTIPLY', n.step(n.noise(5, 6, 0.7), 0.5, 0.8), 0.35), clamp=True)
        col = n.mix(haze, (0.002, 0.002, 0.002), (0.085, 0.076, 0.062))
        r = n.math('ADD', r, n.math('MULTIPLY', haze, 0.45), clamp=True)
    if nor is not None:
        nm = n.new('NormalMap', uv_map='UVMap')
        n.put(nm.inputs['Color'], nor)
        nm.inputs['Strength'].default_value = bump
        no = nm.outputs[0]
    else:
        no = n.new('NewGeometry').outputs['Normal']
    ne = n.new('VectorMath', operation='MULTIPLY_ADD')
    n.put(ne.inputs[0], no)
    ne.inputs[1].default_value = ne.inputs[2].default_value = (0.5, 0.5, 0.5)
    val = n.new('CombineColor')
    n.put(val.inputs[0], a)
    n.put(val.inputs[1], r)
    val.inputs[2].default_value = 1.0
    for aov, v in (('col', col), ('nrm', ne.outputs[0]), ('val', val.outputs[0])):
        o = n.new('OutputAOV', aov_name=aov)
        n.put(o.inputs['Color'], v)
    e = n.new('Emission')
    e.inputs[0].default_value = (0.5, 0.5, 0.5, 1)
    n.t.links.new(e.outputs[0], n.new('OutputMaterial').inputs[0])
    _mats[name] = m
    return m


def surfaces():
    """The usual ones by short name."""
    return dict(
        paint=lambda: mat('paint', flat=(0.76, 0.75, 0.70), grain='paint_white', mask=TINT, chip=0.05, under='boards_grey', worn=0.42, bump=0.16, rough=0.46, grime=0.6, streak=0.22),
        paint2=lambda: mat('paint2', flat=(0.72, 0.70, 0.65), grain='paint_white', mask=TINT, chip=0.24, under='boards_grey', worn=0.5, bump=0.3, rough=0.6, grime=0.65, streak=0.35),
        oak=lambda: mat('oak', 'beam_old', (1.5, 1.24, 0.95), PLAIN, grime=0.6, worn=0.3, chip=0.02, rough=0.6),
        wood=lambda: mat('wood', 'RawWood', (0.8, 0.72, 0.62), PLAIN, grime=0.6),
        log=lambda: mat('log', 'beam_old', (2.3, 2.1, 1.85), TINT, grime=0.5, bump=1.3, streak=0.3),
        moss=lambda: mat('moss', 'mortar', (0.5, 0.52, 0.3), PLAIN, grime=0.8),
        beam=lambda: mat('beam', 'beam_old', (1.35, 1.2, 1.0), PLAIN, grime=0.6),
        boards=lambda: mat('boards', 'boards_grey', (1.05, 1.0, 0.94), PLAIN, grime=0.6),
        stone=lambda: mat('stone', 'stone_trim', (1.7, 1.66, 1.6), TINT, sat=0.45, grime=0.6, worn=0.4, chip=0.03, streak=0.4),
        rock=lambda: mat('rock', 'stone', (1.25, 1.2, 1.12), PLAIN, sat=0.7, grime=0.6),
        brick=lambda: mat('brick', 'brick', (1.55, 1.7, 1.85), PLAIN, sat=0.8, grime=0.5, worn=0.6, chip=0.05, bump=1.2),
        mortar=lambda: mat('mortar', 'mortar', (1.1, 1.08, 1.02), PLAIN, sat=0.6, grime=0.4),
        plaster=lambda: mat('plaster', 'plaster_white', (1.5, 1.48, 1.42), TINT, sat=0.4, grime=0.4),
        concrete=lambda: mat('concrete', 'concrete', (1.5, 1.48, 1.42), PLAIN, sat=0.6, grime=0.55, streak=0.4),
        iron=lambda: mat('iron', 'iron', (0.17, 0.15, 0.14), PLAIN, sat=0.9, grime=0.4, rough=0.55),
        rust=lambda: mat('rust', 'iron', (0.75, 0.62, 0.55), PLAIN, grime=0.5, rough=0.85),
        steel=lambda: mat('steel', 'zinc', (1.35, 1.42, 1.38), TINT, chip=0.16, under='iron', worn=0.5, rough=0.55, grime=0.5),
        zinc=lambda: mat('zinc', 'zinc', (1.7, 1.75, 1.8), PLAIN, rough=0.45, grime=0.5, streak=0.4),
        brass=lambda: mat('brass', None, flat=(0.36, 0.23, 0.07), rough=0.34, grime=0.8),
        enamel=lambda: mat('enamel', None, flat=(0.62, 0.62, 0.58), rough=0.25, grime=0.6, chip=0.06, worn=0.4),
        blue=lambda: mat('blue', None, flat=(0.02, 0.04, 0.2), rough=0.3, grime=0.4),
        cloth=lambda: mat('cloth', None, flat=(0.7, 0.68, 0.62), rough=0.95, mask=TINT, grime=0.6, streak=0.5),
        cloth2=lambda: mat('cloth2', None, flat=(0.16, 0.07, 0.05), rough=0.95, grime=0.5),
        book1=lambda: mat('book1', None, flat=(0.2, 0.05, 0.03), rough=0.7),
        book2=lambda: mat('book2', None, flat=(0.05, 0.09, 0.06), rough=0.7),
        book3=lambda: mat('book3', None, flat=(0.25, 0.18, 0.09), rough=0.7),
        book4=lambda: mat('book4', None, flat=(0.05, 0.07, 0.13), rough=0.7),
        blue2=lambda: mat('blue2', None, flat=(0.2, 0.28, 0.33), rough=0.6),
        glass=lambda: mat('glass', None, flat=(0, 0, 0), rough=0.05, mask=GLASS, film=True),
        hole=lambda: mat('hole', None, flat=(0, 0, 0), rough=1.0, mask=GLASS, grime=0),
        clay=lambda: mat('clay', 'tile', (1.35, 1.35, 1.35), PLAIN, grime=0.5),
        white=lambda: mat('white', flat=(0.78, 0.77, 0.73), grain='paint_white', mask=PLAIN, chip=0.08, under='boards_grey', worn=0.4, bump=0.18, rough=0.5, grime=0.5),
    )


S = surfaces()


class Sheet:
    def __init__(self, name, span, tile=False, cut=False, seed=1):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        _mats.clear()
        self.name, self.span, self.tile, self.cut = name, span, tile, cut
        self.r = random.Random(seed)
        self.items = []
        self.coll = bpy.context.scene.collection

    def item(self, name, x, y, w, h, k=1.0, **meta):
        """Starts a piece with its lower left corner at (x, y) of the sheet, w by h metres, drawn at scale k."""
        self.at = (x, y, k)
        self.cur = dict(name=name, w=w, h=h, rect=[x / self.span, y / self.span, (x + w * k) / self.span, (y + h * k) / self.span], **meta)
        self.items.append(self.cur)
        return self

    def mesh(self, verts, faces, m, uvs=None, bevel=0.0, seg=2, smooth=False, periodic=None):
        """verts in the piece's own metres; uvs per corner in metres, wood grain along v."""
        ox, oy, k = self.at
        v = np.asarray(verts, float) * k + (ox, oy, 0)
        for dx in ((-self.span, 0, self.span) if (self.tile if periodic is None else periodic) else (0,)):
            if dx and (v[:, 0].max() + dx < -0.02 or v[:, 0].min() + dx > self.span + 0.02):
                continue
            me = bpy.data.meshes.new('m')
            me.from_pydata((v + (dx, 0, 0)).tolist(), [], faces)
            uv = me.uv_layers.new(name='UVMap')
            if uvs is None:
                uvs = self.unfold(np.asarray(verts, float), faces)
            uv.data.foreach_set('uv', np.asarray(uvs, np.float32).ravel())
            me.materials.append(S[m]())
            me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), smooth))
            me.update()
            ob = bpy.data.objects.new('o', me)
            if bevel > 0:
                b = ob.modifiers.new('b', 'BEVEL')
                b.width, b.segments, b.limit_method, b.angle_limit = bevel * k, seg, 'ANGLE', math.radians(28)
            self.coll.objects.link(ob)
        return self

    def unfold(self, v, faces, along=None):
        size = np.ptp(v, 0)
        g = int(np.argmax(size)) if along is None else along
        off = (self.r.uniform(0, 5), self.r.uniform(0, 5))
        out = []
        for f in faces:
            p = v[list(f)]
            n = np.cross(p[1] - p[0], p[2] - p[0])
            d = int(np.argmax(np.abs(n)))
            axes = [i for i in range(3) if i != d]
            if g in axes:
                axes = [i for i in axes if i != g] + [g]
            out += [(q[axes[0]] + off[0], q[axes[1]] + off[1]) for q in p]
        return out

    def box(self, x0, x1, y0, y1, z0, z1, m, bevel=0.003, turn=0.0, along=None, lean=0.0, seg=2):
        """turn in degrees about the middle; lean pushes the top out."""
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))

        def at(x, y, z):
            z += lean * (y - y0) / max(y1 - y0, 1e-6)
            return (cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c, z)
        v = [at(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        F = dict(f=(4, 5, 6, 7), l=(0, 4, 7, 3), r=(5, 1, 2, 6), t=(7, 6, 2, 3), b=(0, 1, 5, 4), k=(3, 2, 1, 0))
        fs = [F[k] for k in 'flrtbk']
        raw = np.array([(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])
        return self.mesh(v, fs, m, self.unfold(raw, fs, along), bevel, seg)

    def profile(self, pts, x0, x1, m, ends=True, bevel=0.0):
        """Moulding: outline (z, y) from the bottom at the wall round the front to the top at the wall, pulled along x."""
        p = np.asarray(pts, float)
        n = len(p)
        v = [(x, q[1], q[0]) for x in (x0, x1) for q in p]
        fs = [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)]
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        o = (self.r.uniform(0, 5), self.r.uniform(0, 5))
        uv = []
        for i in range(n - 1):
            uv += [(d[i] + o[0], x0 + o[1]), (d[i] + o[0], x1 + o[1]), (d[i + 1] + o[0], x1 + o[1]), (d[i + 1] + o[0], x0 + o[1])]
        if ends:
            fs += [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
            uv += [(q[0] + o[0], q[1] + o[1]) for q in p[::-1]] + [(q[0] + o[0], q[1] + o[1]) for q in p]
        return self.mesh(v, fs, m, uv, bevel)

    def rod(self, a, b, r, m, n=12, r1=None):
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = b - a
        L = np.linalg.norm(d)
        d /= L
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        r1 = r if r1 is None else r1

        def ring(c, q, k):
            return [c + q * (math.cos(i / k * 2 * math.pi) * u + math.sin(i / k * 2 * math.pi) * w) for i in range(k)]
        v = ring(a, r, n) + ring(b, r1, n)
        fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
        o = (self.r.uniform(0, 5), self.r.uniform(0, 5))
        uv = []
        for i in range(n):
            uv += [(i / n * r * 6.3 + o[0], o[1]), ((i + 1) / n * r * 6.3 + o[0], o[1]), ((i + 1) / n * r * 6.3 + o[0], L + o[1]), (i / n * r * 6.3 + o[0], L + o[1])]
        uv += [(p[0] + o[0], p[1] + o[1]) for p in ring(a, r, n)[::-1]] + [(p[0] + o[0], p[1] + o[1]) for p in ring(b, r1, n)]
        return self.mesh(v, fs, m, uv, smooth=True)

    def ball(self, c, r, m, squash=(1, 1, 1), n=10):
        v, fs = [], []
        for j in range(1, n):
            for i in range(2 * n):
                t, p = j / n * math.pi, i / n * math.pi
                v.append((c[0] + r * squash[0] * math.sin(t) * math.cos(p), c[1] + r * squash[1] * math.sin(t) * math.sin(p), c[2] + r * squash[2] * math.cos(t)))
        for j in range(n - 2):
            for i in range(2 * n):
                k = (i + 1) % (2 * n)
                fs.append((j * 2 * n + i, (j + 1) * 2 * n + i, (j + 1) * 2 * n + k, j * 2 * n + k))
        fs += [tuple(range(2 * n)), tuple(range((n - 2) * 2 * n, (n - 1) * 2 * n))[::-1]]
        return self.mesh(v, fs, m, smooth=True)

    def plate(self, pts, z, m, thick=0.004, bevel=0.0):
        """Flat piece with any outline, counter-clockwise."""
        n = len(pts)
        v = [(*p, z - thick) for p in pts] + [(*p, z) for p in pts]
        fs = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.mesh(v, fs, m, bevel=bevel)

    def pane(self, x0, x1, y0, y1, z, state='whole'):
        """Glass; `broken` leaves shards in the frame and a dark hole."""
        r = self.r
        e = 0.004
        if state == 'whole':
            t = [r.uniform(-0.0022, 0.0022) for _ in range(4)]
            self.mesh([(x0 - e, y0 - e, z + t[0]), (x1 + e, y0 - e, z + t[1]), (x1 + e, y1 + e, z + t[2]), (x0 - e, y1 + e, z + t[3])], [(0, 1, 2, 3)], 'glass')
            return self
        self.mesh([(x0 - e, y0 - e, z - 0.02), (x1 + e, y0 - e, z - 0.02), (x1 + e, y1 + e, z - 0.02), (x0 - e, y1 + e, z - 0.02)], [(0, 1, 2, 3)], 'hole')
        if state == 'gone':
            return self
        w, h, cx, cy = x1 - x0, y1 - y0, x0 + (x1 - x0) * r.uniform(0.35, 0.65), y0 + (y1 - y0) * r.uniform(0.35, 0.65)
        rim = [(x0 + w * t, y0) for t in np.linspace(0, 1, 5)] + [(x1, y0 + h * t) for t in np.linspace(0, 1, 6)[1:]] + [(x1 - w * t, y1) for t in np.linspace(0, 1, 5)[1:]] + [(x0, y1 - h * t) for t in np.linspace(0, 1, 6)[1:-1]]
        for i in range(len(rim)):
            a, b = rim[i], rim[(i + 1) % len(rim)]
            if r.random() < 0.3:
                continue
            d = r.uniform(0.12, 0.62)
            m = ((a[0] + b[0]) / 2 * (1 - d) + cx * d + r.uniform(-0.03, 0.03) * w, (a[1] + b[1]) / 2 * (1 - d) + cy * d + r.uniform(-0.03, 0.03) * h)
            self.mesh([(*a, z), (*b, z), (*m, z + r.uniform(-0.004, 0.006))], [(0, 1, 2)], 'glass')
        return self

    def render(self, samples=64):
        s = bpy.context.scene
        s.render.engine = 'CYCLES'
        p = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA'):
            try:
                p.compute_device_type = kind
                p.refresh_devices()
                for d in p.devices:
                    d.use = d.type == kind
                s.cycles.device = 'GPU'
                break
            except TypeError:
                continue
        s.cycles.samples, s.cycles.use_denoising, s.cycles.use_adaptive_sampling, s.cycles.max_bounces = samples, False, False, 0
        s.cycles.filter_width = 1.1
        s.render.film_transparent = True
        s.render.resolution_x = s.render.resolution_y = SIZE
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        cam.data.type, cam.data.ortho_scale = 'ORTHO', self.span
        cam.location = (self.span / 2, self.span / 2, 5)
        s.collection.objects.link(cam)
        s.camera = cam
        vl = s.view_layers[0]
        for a in ('col', 'nrm', 'val'):
            v = vl.aovs.add()
            v.name, v.type = a, 'COLOR'
        raw = OUT_RAW / f'{self.name}.exr'
        f = s.render.image_settings
        try:
            f.media_type = 'MULTI_LAYER_IMAGE'
        except (AttributeError, TypeError):
            pass
        f.file_format, f.color_depth, f.exr_codec = 'OPEN_EXR_MULTILAYER', '16', 'ZIP'
        s.view_settings.view_transform = 'Raw'
        s.render.filepath = str(raw)
        bpy.ops.render.render(write_still=True)
        import OpenImageIO as oiio
        im, px, i = oiio.ImageInput.open(str(raw)), {}, 0
        while im.seek_subimage(i, 0):
            px[im.spec().channelnames[0].split('.')[-2]] = im.read_image(i, 0, 0, 4, oiio.FLOAT)
            i += 1
        im.close()
        np.savez_compressed(OUT_RAW / f'{self.name}.npz', alpha=px['Combined'][..., 3].astype(np.float16), **{a: px[a][..., :3].astype(np.float16) for a in ('col', 'nrm', 'val')})
        raw.unlink()
        (OUT_RAW / f'{self.name}.json').write_text(json.dumps(dict(sheet=self.name, span=self.span, cut=self.cut, items=self.items)))
        print('SHEET', self.name, [i['name'] for i in self.items])


def arc(cz, cy, r, a0, a1, n=8):
    return [(cz + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


OUT_RAW = Path(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else HERE
WANT = sys.argv[sys.argv.index('--') + 2:] if '--' in sys.argv else []
