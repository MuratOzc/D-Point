"""Ornaments for one-of-a-kind buildings. Everything is given in the frame of the building as the game has it: metres, x right, y up, z towards the front.

    k = Kit('duomo', 'coast')              the building from art/landmarks/shapes.ts
    f = k.wall(0)                          frame on an outer wall: s along it from the left, y up, d out of it
    with k.piece('portal', f.at(6, 3, 0)): everything made inside hangs on the cell that is nearest to that point and falls with it
        k.box(f, (s0, s1), (y0, y1), (d0, d1), STONE)
        k.solid(f, (s0, s1), (y0, y1), (d0, d1), 'stone')      what a tank and a shell meet; needed for everything below 4 m and thicker than 0.25 m
    k.finish(build)                        occlusion, three steps, <name>.glb, pictures

A material is a layer of src/view/env/houses/surfaces.ts with a tint: M('trim', 0xd9cba6, slot='trim'). Nothing has a picture of its own.
"""
import json
import math
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools' / 'blender'))
import dpkit as dp

TAU = math.pi * 2
OUT = dp.ASSETS / 'houses' / 'fit'
SHEETS = ('orna', 'ornb')
TO_BLENDER = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)


def lin(h):
    return [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)]


class M:
    """Surface: texture layer, tint (sRGB), brightness, the colour slot of the house it follows, glass."""
    def __init__(self, layer, tint=0xffffff, k=1.0, slot='none', glass=False):
        self.layer, self.tint, self.k, self.slot, self.glass = layer, tint, k, slot, glass

    @property
    def name(self):
        return f"{self.layer}@{self.slot}#{self.tint:06x}*{self.k:.2f}{'!' if self.glass else ''}"

    def dim(self, k):
        return M(self.layer, self.tint, self.k * k, self.slot, self.glass)


GLASS = M('zinc', glass=True)
IRON, LEAD = M('zinc', 0x4a4644, 0.42), M('zinc', 0x8a8f94, 0.55)
COPPER, GILT = M('zinc', 0x9dbcae, 0.72), M('zinc', 0xe8b84a, 1.5)
OAK, BEAM = M('timber', 0xffffff, 0.8), M('timber', 0xffffff, 1.15)


class Frame:
    def __init__(self, o, x, y, z):
        self.o, self.x, self.y, self.z = (np.array(v, float) for v in (o, x, y, z))

    def at(self, a, b, c=0.0):
        return self.o + self.x * a + self.y * b + self.z * c

    def sub(self, a, b, c=0.0, turn=0.0, tilt=0.0):
        """The same frame moved, turned about its y and then tilted about its x, in degrees."""
        t, g = math.radians(turn), math.radians(tilt)
        x, z = self.x * math.cos(t) - self.z * math.sin(t), self.x * math.sin(t) + self.z * math.cos(t)
        return Frame(self.at(a, b, c), x, self.y * math.cos(g) + z * math.sin(g), z * math.cos(g) - self.y * math.sin(g))

    def plan(self, a=0.0, b=0.0):
        """Seen from above: x out of the wall, y along it, z up."""
        return Frame(self.at(a, b), self.z, self.x, self.y)

    def roll(self, deg):
        t = math.radians(deg)
        return Frame(self.o, self.x * math.cos(t) + self.y * math.sin(t), self.y * math.cos(t) - self.x * math.sin(t), self.z)


WORLD = Frame((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))


def arc(cx, cy, r, a0, a1, n):
    """Points on a circle, degrees, 0 = +x, counter-clockwise."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


class Kit:
    def __init__(self, name, map_id, scratch=None):
        a = dp.argv()
        self.name, self.lod, self.parts, self.now = name, 0, {}, None
        self.edge = 0.0
        self.look = Path(a[a.index('--look') + 1]) if '--look' in a else None
        self.views = a[a.index('--views') + 1].split(';') if '--views' in a else []
        self.write = '--dry' not in a
        self.show = int(a[a.index('--step') + 1]) if '--step' in a else 0
        self.scratch = Path(scratch or tempfile.mkdtemp()) / 'shapes'
        r = subprocess.run(['node', 'art/landmarks/shapes.ts', map_id, str(self.scratch), name], cwd=dp.ROOT, capture_output=True, text=True)
        if r.returncode:
            sys.exit(r.stdout + r.stderr)
        self.shape = json.loads((self.scratch / f'{name}.json').read_text())
        self.skin = self.shape['skin']
        dp.reset()
        self.mats = {}

    def wall(self, i):
        w = self.shape['walls'][i]
        f = Frame((w['o'][0], 0, w['o'][1]), (w['u'][0], 0, w['u'][1]), (0, 1, 0), (w['n'][0], 0, w['n'][1]))
        f.w, f.length, f.thick, f.levels, f.openings, f.lean = w, w['length'], w['thick'], w['levels'], w['openings'], w['lean']
        return f

    def walls(self, wing=None, facing=None, inner=False):
        """Frames of the outer walls, by wing and by the way they look, e.g. facing=(0, 1) for the front."""
        out = []
        for i, w in enumerate(self.shape['walls']):
            if (inner or not w['inner']) and (wing is None or w['wing'] == wing) and (facing is None or w['n'][0] * facing[0] + w['n'][1] * facing[1] > 0.95):
                f = self.wall(i)
                f.index = i
                out.append(f)
        return out

    @contextmanager
    def piece(self, name, on):
        """`on` is a point (game frame) inside the cell that carries the piece."""
        key, n = name, 1
        while key in self.parts:
            n += 1
            key = f'{name}{n}'
        self.parts[key] = {'on': [round(float(v), 3) for v in on], 'bits': []}
        before, self.now = self.now, key
        yield
        self.now = before
        if not self.parts[key]['bits']:
            del self.parts[key]

    def _holder(self, on):
        """Name of the cell that carries a point, as `carrier` in fit.ts finds it; None when it was gone before the battle."""
        def reach(q):
            c, s, dx, dz = math.cos(q['yaw']), math.sin(q['yaw']), on[0] - q['c'][0], on[2] - q['c'][2]
            o = abs(dx * c - dz * s) - q['h'][0], abs(on[1] - q['c'][1]) - q['h'][1], abs(dx * s + dz * c) - q['h'][2]
            return math.hypot(*(max(0, v) for v in o)) + max(o) * 0.001
        carries = lambda q: q['part'] not in ('partition', 'balcony') and q['form'].get('look') != 'fitted'
        best = min((q for q in self.shape['cells'] if carries(q)), key=reach)
        return None if any(reach(q) < reach(best) for q in self.shape['lost'] if carries(q)) else best['name']

    def solids(self, f, boxes, mat, cuts=(), up=False, rest=False):
        """Cells of its own for the piece, which plain/export.py cuts at `cuts` (metres along x of the frame, or `up`), one part for each box (s, y, d). A box that starts above the ground hangs on the cell the piece named; `rest`, and all but the first of a stack or stairs: on what stands under it."""
        p = self.parts[self.now]
        own, on = [], np.array(p['on'], float)
        for (s0, s1), (y0, y1), (d0, d1) in boxes:
            foot, low = f.at((s0 + s1) / 2, y0, (d0 + d1) / 2), rest or (len(cuts) and any(b[1][0] != y0 for b in boxes))
            hold = self._holder(on + f.x * np.dot(foot - on, f.x) if len(boxes) > 1 else on)
            if foot[1] >= 0.3 and not low and hold is None:
                return
            own.append({'at': foot, 'size': (s1 - s0, y1 - y0, d1 - d0), 'yaw': math.atan2(-f.x[2], f.x[0]), 'mat': mat, 'on': hold if foot[1] >= 0.3 and not low else None})
        p['solids'], p['cut'] = own, (f.y if up else f.x, [float(f.at(0, c)[1] if up else np.dot(f.at(c, 0), f.x)) for c in cuts])
        p['on'] = [round(float(v), 3) for v in own[0]['at'] + (0, own[0]['size'][1] / 2, 0)]

    def solid(self, f, s, y, d, mat, **o):
        self.solids(f, [(s, y, d)], mat, **o)

    def twins(self, f, s, y, d, mat):
        """A door case: a post on each side of the middle of the frame, and the piece falls by halves."""
        self.solids(f, [((-s[1], -s[0]), y, d), (s, y, d)], mat, (0,))

    def _add(self, v, faces, mat, uv=None, smooth=35, bevel=0.0, axes=None, room=None):
        self.parts[self.now]['bits'].append((np.asarray(v, float), faces, mat, uv, smooth, bevel if self.lod == 0 else 0.0, axes, room))

    def n(self, near, middle=None, far=None):
        """Number of segments for this step."""
        middle = max(3, near // 2) if middle is None else middle
        return (near, middle, max(3, middle // 2) if far is None else far)[self.lod]

    def tile(self, f, poly, rect, box, d, mat):
        """A flat outline (s, y) that shows a rectangle (u, v, width, height in 0..1) of a sheet; `box` = the metres (s, y, width, height) the rectangle covers."""
        (u, v, uw, vh), (x, y, w, h) = rect, box
        faces = [list(range(len(poly)))]
        if np.dot(np.cross(f.x, f.y), f.z) < 0:
            faces = [faces[0][::-1]]
        self._add([f.at(a, b, d) for a, b in poly], faces, mat, [(u + (a - x) / w * uw, v + (b - y) / h * vh) for a, b in poly], 1, room=poly)

    def box(self, f, s, y, d, mat, bevel=None, taper=0.0, foot=True):
        """Spans along the three axes of the frame. `taper`: metres it gets narrower on each side at the top. A side at d = 0 lies on the wall and is left out."""
        t = taper
        c = [(s[0], y[0], d[0]), (s[1], y[0], d[0]), (s[1], y[0], d[1]), (s[0], y[0], d[1]), (s[0] + t, y[1], d[0] + t), (s[1] - t, y[1], d[0] + t), (s[1] - t, y[1], d[1] - t), (s[0] + t, y[1], d[1] - t)]
        faces = [[3, 2, 6, 7], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4]] + ([[1, 0, 4, 5]] if d[0] else []) + ([[0, 1, 2, 3]] if foot else [])
        self._solid(f, c, faces, mat, bevel)

    def _solid(self, f, c, faces, mat, bevel, smooth=35):
        if np.dot(np.cross(f.x, f.y), f.z) < 0:
            faces = [list(reversed(q)) for q in faces]
        self._add([f.at(*p) for p in c], faces, mat, None, smooth, self.edge if bevel is None else bevel, (f.x, f.y, f.z))

    def block(self, f, w, h, dep, mat, **o):
        self.box(f, (-w / 2, w / 2), (0, h), (-dep / 2, dep / 2), mat, **o)

    def prism(self, f, poly, d, mat, bevel=None, smooth=35):
        """A flat outline (s, y), counter-clockwise from outside, as thick as d = (back, front)."""
        n = len(poly)
        c = [(p[0], p[1], d[1]) for p in poly] + [(p[0], p[1], d[0]) for p in poly]
        self._solid(f, c, [list(range(n))] + ([list(range(2 * n - 1, n - 1, -1))] if d[0] else []) + [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)], mat, bevel, smooth)

    def beam(self, a, b, w, h, mat, up=(0, 1, 0), bevel=0.0):
        a, b = np.array(a, float), np.array(b, float)
        x = unit(b - a)
        z = unit(np.cross(x, np.array(up, float)))
        if np.linalg.norm(np.cross(x, np.array(up, float))) < 1e-6:
            z = unit(np.cross(x, np.array((1.0, 0, 0))))
        f = Frame(a, x, np.cross(z, x), z)
        self.box(f, (0, float(np.linalg.norm(b - a))), (-h / 2, h / 2), (-w / 2, w / 2), mat, bevel=bevel)

    def tube(self, path, r, n, mat, caps=False, closed=False):
        """A round bar along points of the game frame."""
        p = np.array(path, float)
        m, n = len(p), max(3, n)
        t = np.array([unit((p[(i + 1) % m] if closed or i + 1 < m else p[i]) - (p[i - 1] if closed or i else p[i])) for i in range(m)])
        side = unit(np.cross(t[0], (0, 1, 0))) if abs(t[0][1]) < 0.95 else np.array((1.0, 0, 0))
        v, uv, run = [], [], 0.0
        for i in range(m + (1 if closed else 0)):
            q, j = p[i % m], i % m
            side = unit(side - t[j] * np.dot(side, t[j]))
            up = np.cross(t[j], side)
            run += np.linalg.norm(q - p[(i - 1) % m]) if i else 0
            for g in range(n + 1):
                a = TAU * g / n
                v.append(q + (side * math.cos(a) + up * math.sin(a)) * r)
                uv.append((run, r * a))
        faces = [[i * (n + 1) + g, i * (n + 1) + g + 1, (i + 1) * (n + 1) + g + 1, (i + 1) * (n + 1) + g] for i in range(m - (0 if closed else 1)) for g in range(n)]
        if caps:
            faces += [list(range(n - 1, -1, -1)), [(m - 1) * (n + 1) + g for g in range(n)]]
        self._add(v, faces, mat, uv, 60)

    def lathe(self, f, profile, n, mat, a0=0.0, a1=360.0, smooth=40, flute=0.0, lid=True):
        """Turned round the y axis of the frame. profile = (radius, height) from the foot to the top."""
        full, v, uv, run = abs(a1 - a0) > 359.9, [], [], 0.0
        r0 = max(p[0] for p in profile)
        for j, (r, h) in enumerate(profile):
            run += math.hypot(r - profile[j - 1][0], h - profile[j - 1][1]) if j else 0
            for i in range(n + 1):
                a = math.radians(a0 + (a1 - a0) * i / n)
                q = r * (1 - flute * (i % 2))
                v.append(f.at(math.sin(a) * q, h, math.cos(a) * q))
                uv.append((a * r0, run))
        w = n + 1
        faces = [[j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i] for j in range(len(profile) - 1) for i in range(n)]
        if lid and full and profile[-1][0] > 0.01:
            faces.append([(len(profile) - 1) * w + i for i in range(n)])
        if lid and full and profile[0][0] > 0.01:
            faces.append([i for i in range(n - 1, -1, -1)])
        if np.dot(np.cross(f.x, f.y), f.z) < 0:
            faces = [list(reversed(q)) for q in faces]
        self._add(v, faces, mat, uv, smooth)

    def ball(self, f, r, mat, n=10, squash=1.0):
        m = max(3, self.n(n) // 2)
        self.lathe(f, [(r * math.sin(math.pi * i / m), -r * squash * math.cos(math.pi * i / m)) for i in range(m + 1)], self.n(n), mat, smooth=80, lid=False)

    def mould(self, f, path, profile, mat, closed=False, smooth=32, ends=True):
        """A moulding along a line (s, y) on a frame. profile = (r, d): r to the left of the line's direction, d out of the wall; from the inner side over the front to the outer side."""
        p, m = [np.array(q, float) for q in path], len(path)
        nrm = []
        for i in range(m):
            a = unit(p[i] - p[i - 1]) if (i or closed) else None
            b = unit(p[(i + 1) % m] - p[i]) if (i + 1 < m or closed) else None
            la, lb = (np.array((-t[1], t[0])) if t is not None else None for t in (a, b))
            if la is None or lb is None:
                nrm.append(lb if la is None else la)
            else:
                q = unit(la + lb)
                nrm.append(q / max(0.35, float(np.dot(q, la))))
        k, v, uv, faces, run = len(profile), [], [], [], 0.0
        prof = np.concatenate([[0], np.cumsum([math.hypot(profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]) for j in range(k - 1)])])
        for i in range(m + (1 if closed else 0)):
            j = i % m
            run += float(np.linalg.norm(p[j] - p[(i - 1) % m])) if i else 0
            for g, (r, d) in enumerate(profile):
                q = p[j] + nrm[j] * r
                v.append(f.at(q[0], q[1], d))
                uv.append((run, prof[g]))
        for i in range(m - (0 if closed else 1)):
            for g in range(k - 1):
                faces.append([i * k + g, (i + 1) * k + g, (i + 1) * k + g + 1, i * k + g + 1])
        if ends and not closed:
            faces += [list(range(k)), [m * k - 1 - g for g in range(k)]]
        if np.dot(np.cross(f.x, f.y), f.z) < 0:
            faces = [list(reversed(q)) for q in faces]
        self._add(v, faces, mat, uv, smooth)

    def cornice(self, f, s0, s1, y, profile, mat, ends=('back', 'back')):
        """A straight moulding, profile (d out, h up). Ends: 'back' returns to the wall, 'mitre' meets the same moulding on the next wall of a corner, 'flat' is cut."""
        k, v, uv, faces = len(profile), [], [], []
        prof = np.concatenate([[0], np.cumsum([math.hypot(profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]) for j in range(k - 1)])])
        rows = ([(s0, -1, 0)] if ends[0] == 'back' else []) + [(s0, 0 if ends[0] == 'flat' else -1, 1), (s1, 0 if ends[1] == 'flat' else 1, 1)] + ([(s1, 1, 0)] if ends[1] == 'back' else [])
        for s, out, front in rows:
            for g, (d, h) in enumerate(profile):
                v.append(f.at(s + out * d, y + h, d * front))
                uv.append((s + out * d * (2 - front), prof[g]))
        for i in range(len(rows) - 1):
            for g in range(k - 1):
                faces.append([i * k + g, (i + 1) * k + g, (i + 1) * k + g + 1, i * k + g + 1])
        if ends[0] != 'back' and self.lod == 0:
            faces.append(list(range(k)))
        if ends[1] != 'back' and self.lod == 0:
            faces.append([len(v) - 1 - g for g in range(k)])
        if np.dot(np.cross(f.x, f.y), f.z) < 0:
            faces = [list(reversed(q)) for q in faces]
        self._add(v, faces, mat, uv, 32)

    def sheet(self, pts, faces, mat, both=False, smooth=30):
        """Loose faces from points of the game frame. `both` adds a back a little behind them: houses near by are drawn double sided, faces in one plane would flicker."""
        self._add(pts, faces, mat, None, smooth)
        if both:
            a, b, c = (np.asarray(pts[i], float) for i in faces[0][:3])
            back = unit(np.cross(b - a, c - a)) * 0.025
            self._add([np.asarray(p, float) - back for p in pts], [list(reversed(q)) for q in faces], mat, None, smooth)

    def _material(self, m):
        if m.name in self.mats:
            return self.mats[m.name]
        b = bpy.data.materials.new(m.name)
        b.use_nodes = True
        t = b.node_tree
        p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        size = 1 if m.layer in SHEETS else self.shape['sizes'][self.shape['layers'].index(m.layer)]
        slot = lin(self.skin[m.slot]) if m.slot in self.skin else [1, 1, 1]
        tint = [min(4, c * s * m.k) for c, s in zip(lin(m.tint), slot)]
        if m.glass:
            p.inputs['Base Color'].default_value = (0.02, 0.025, 0.03, 1)
            p.inputs['Roughness'].default_value = 0.08
        else:
            uv, mp = t.nodes.new('ShaderNodeUVMap'), t.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (1 / size, 1 / size, 1)
            t.links.new(uv.outputs[0], mp.inputs[0])
            c, n = (dp._tex(t, dp.image(dp.ASSETS / 'houses' / f'{m.layer}{e}.webp', bool(e))) for e in ('', '_n'))
            for i in (c, n):
                t.links.new(mp.outputs[0], i.inputs[0])
            mul = t.nodes.new('ShaderNodeVectorMath')
            mul.operation = 'MULTIPLY'
            mul.inputs[1].default_value = tint
            t.links.new(c.outputs[0], mul.inputs[0])
            t.links.new(mul.outputs[0], p.inputs['Base Color'])
            sep, com, nm = t.nodes.new('ShaderNodeSeparateColor'), t.nodes.new('ShaderNodeCombineColor'), t.nodes.new('ShaderNodeNormalMap')
            t.links.new(n.outputs[0], sep.inputs[0])
            t.links.new(sep.outputs[0], com.inputs[0])
            t.links.new(sep.outputs[1], com.inputs[1])
            com.inputs[2].default_value = 1
            t.links.new(com.outputs[0], nm.inputs['Color'])
            t.links.new(nm.outputs[0], p.inputs['Normal'])
            t.links.new(sep.outputs[2], p.inputs['Roughness'])
            p.inputs['Metallic'].default_value = 0.6 if m.layer == 'zinc' else 0.4 if m.layer == 'corrugated' else 0
        self.mats[m.name] = b
        return b

    def body(self):
        """The building as the game draws it, for the pictures and for the occlusion."""
        s, raw = self.shape, (self.scratch / f'{self.name}.bin').read_bytes()
        nv, ni, o = s['verts'], s['index'], 0

        def take(t, n):
            nonlocal o
            a = np.frombuffer(raw, t, n, o)
            o += a.nbytes
            return a
        pos, uv, idx, dat, tint = take('f4', nv * 3).reshape(-1, 3), take('f4', nv * 2).reshape(-1, 2), take('u4', ni).reshape(-1, 3), take('u1', nv * 4).reshape(-1, 4), take('u1', nv * 4).reshape(-1, 4)
        me = bpy.data.meshes.new('body')
        me.from_pydata((pos @ TO_BLENDER.T).tolist(), [], idx.tolist())
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', uv[idx.ravel()].astype('f4').ravel())
        first, keys, index = idx[:, 0], {}, np.zeros(len(idx), int)
        for i, v in enumerate(first):
            key = (dat[v][0], tuple(tint[v]), dat[v][2] == 210)
            if key not in keys:
                c = [(x / 127.5) ** 2 for x in tint[v][:3]]
                m = M(s['layers'][key[0]], glass=bool(key[2]))
                slot = s['slots'][tint[v][3]]
                m2 = self._raw(m, [a * b for a, b in zip(c, lin(self.skin[slot]) if slot in self.skin else [1, 1, 1])], len(keys))
                me.materials.append(m2)
                keys[key] = len(keys)
            index[i] = keys[key]
        me.polygons.foreach_set('material_index', index)
        ob = bpy.data.objects.new('body', me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def _raw(self, m, tint, i):
        h = self.mats.pop(m.name, None)
        b = self._material(m)
        self.mats.pop(m.name)
        if h:
            self.mats[m.name] = h
        b.name = f'body{i}'
        for n in b.node_tree.nodes:
            if n.type == 'VECT_MATH':
                n.inputs[1].default_value = [min(4, c) for c in tint]
        return b

    def _mesh(self, key):
        """All bits of one piece as one mesh with UVs in metres and shading by angle."""
        bm, mats, uvl = bmesh.new(), [], None
        uvl, rml = bm.loops.layers.uv.new('UVMap'), bm.loops.layers.uv.new('room')
        for v, faces, mat, uv, smooth, bevel, axes, room in self.parts[key]['bits']:
            if mat.name not in mats:
                mats.append(mat.name)
                self._material(mat)
            b = bmesh.new()
            l2, l3 = b.loops.layers.uv.new('UVMap'), b.loops.layers.uv.new('room')
            vs = [b.verts.new(p) for p in v]
            for q in faces:
                if len({tuple(np.round(v[i], 6)) for i in q}) < 3:
                    continue
                try:
                    fc = b.faces.new([vs[i] for i in q])
                except ValueError:
                    continue
                if uv is not None:
                    for loop, i in zip(fc.loops, q):
                        loop[l2].uv = uv[i]
                        if room is not None:
                            loop[l3].uv = room[i]
            if uv is not None:
                bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
            if bevel > 0:
                edges = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.5]
                bmesh.ops.bevel(b, geom=edges, offset=bevel, offset_type='OFFSET', segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
            b.normal_update()
            if uv is None:
                ax = [np.array(a) for a in (axes or (WORLD.x, WORLD.y, WORLD.z))]
                for fc in b.faces:
                    n = np.array(fc.normal)
                    g = [abs(float(np.dot(n, a))) for a in ax]
                    i = g.index(max(g))
                    ua, va = (ax[2], ax[1]) if i == 0 else (ax[0], ax[2]) if i == 1 else (ax[0], ax[1])
                    for loop in fc.loops:
                        c = np.array(loop.vert.co)
                        loop[l2].uv = (float(np.dot(c, ua)), float(np.dot(c, va)))
            for e in b.edges:
                e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(3.2) < math.radians(smooth)
            idx = mats.index(mat.name)
            new = {x: bm.verts.new(x.co) for x in b.verts}
            for fc in b.faces:
                g = bm.faces.new([new[x] for x in fc.verts])
                g.material_index, g.smooth = idx, True
                for l0, l1 in zip(fc.loops, g.loops):
                    l1[uvl].uv, l1[rml].uv = l0[l2].uv, l0[l3].uv
            for e in b.edges:
                if not e.smooth:
                    q = bm.edges.get([new[x] for x in e.verts])
                    if q:
                        q.smooth = False
            b.free()
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], ngon_method='EAR_CLIP')
        on, layers = self.parts[key]['on'], [bm.loops.layers.uv.new(n) for n in ('on_xy', 'on_z')]
        for fc in bm.faces:
            for loop in fc.loops:
                loop[layers[0]].uv, loop[layers[1]].uv = on[:2], (on[2], 0)
        for x in bm.verts:
            x.co = (x.co.x, -x.co.z, x.co.y)
        bm.normal_update()
        name = f'{key}_lod{self.lod}'
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for m in mats:
            me.materials.append(self.mats[m])
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        if self.lod == 0:
            dp.only(ob)
            w = ob.modifiers.new('w', 'WEIGHTED_NORMAL')
            w.keep_sharp, w.weight = True, 60
            bpy.ops.object.modifier_apply(modifier='w')
        return ob

    def _joined(self, obs):
        """One mesh for a step: every piece on its own would cost more in names than in triangles."""
        dp.only(*obs)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.join()
        obs[0].name = f'all_lod{self.lod}'
        return obs[0]

    def _occlusion(self, obs, body):
        """Vertex colour: occlusion, and for sheets the place inside the opening the shader draws a room behind, (x + 4) / 8 and y / 4 metres. Corners buried in another block come out black here, not in plain/export.py: ship from there."""
        s = dp.cycles(24)
        s.render.bake.target = 'VERTEX_COLORS'
        s.world = s.world or bpy.data.worlds.new('w')
        s.world.light_settings.distance = 1.6
        for o in obs:
            c = o.data.color_attributes.new('ao', 'BYTE_COLOR', 'CORNER')
            o.data.color_attributes.active_color = c
            o.data.color_attributes.render_color_index = 0
        dp.only(*obs)
        bpy.ops.object.bake(type='AO')
        for o in obs:
            c = o.data.color_attributes['ao']
            a = np.empty(len(c.data) * 4, 'f4')
            c.data.foreach_get('color', a)
            a = a.reshape(-1, 4)
            v = np.empty(len(o.data.loops), 'i4')
            o.data.loops.foreach_get('vertex_index', v)
            tot, cnt = np.zeros(len(o.data.vertices)), np.zeros(len(o.data.vertices))
            np.add.at(tot, v, a[:, 0])
            np.add.at(cnt, v, 1)
            a[:, :3] = np.clip(0.18 + 0.82 * (0.5 * a[:, 0] + 0.5 * (tot / np.maximum(cnt, 1))[v]) ** 0.8, 0, 1)[:, None]
            room = np.empty(len(c.data) * 2, 'f4')
            o.data.uv_layers['room'].data.foreach_get('uv', room)
            a[:, 1:3] = np.clip((room.reshape(-1, 2) + (4, 0)) / (8, 4), 0, 1)
            a[:, 3] = 1
            c.data.foreach_set('color', a.ravel())
            o.data.uv_layers.remove(o.data.uv_layers['room'])

    def finish(self, build):
        """`build(k)` makes all pieces; it runs once per step (near, middle, far) with k.lod set."""
        body, steps = self.body(), []
        for self.lod in (0, 1, 2):
            self.parts = {}
            build(self)
            steps.append([self._joined([self._mesh(key) for key in self.parts])])
        for i, obs in enumerate(steps):
            for o in [o for q in steps for o in q]:
                o.hide_render = True
            for o in obs:
                o.hide_render = False
            self._occlusion(obs, body)
        for i, obs in enumerate(steps):
            print(f'[kit] {self.name} step {i}: {sum(dp.tris(o) for o in obs)} triangles')
        if self.write:
            raw = self.scratch / f'{self.name}.raw.glb'
            obs = [o for q in steps for o in q]
            for o in obs:
                o.hide_render = False
                o.data.validate()
            dp.only(*obs)
            bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                                      export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_image_format='NONE', export_materials='EXPORT')
            OUT.mkdir(parents=True, exist_ok=True)
            r = subprocess.run(['node', 'tools/blender/pack.mjs', str(raw), str(OUT / f'{self.name}.glb')], cwd=dp.ROOT, capture_output=True, text=True)
            print(r.stdout[-300:], r.stderr)
        if self.look:
            for i, obs in enumerate(steps):
                for o in obs:
                    o.hide_render = i != self.show
            self.pictures(body)

    def pictures(self, body):
        """--views 'name:x,y,z>tx,ty,tz[,fov]' in the building frame."""
        s = dp.cycles(40)
        s.cycles.use_denoising = True
        s.render.resolution_x, s.render.resolution_y = 1600, 900
        s.view_settings.view_transform = 'AgX'
        for m in list(self.mats.values()):
            t = m.node_tree
            p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
            ao, mul = t.nodes.new('ShaderNodeVertexColor'), t.nodes.new('ShaderNodeVectorMath')
            split = t.nodes.new('ShaderNodeSeparateColor')
            ao.layer_name, mul.operation = 'ao', 'MULTIPLY'
            t.links.new(ao.outputs[0], split.inputs[0])
            if p.inputs['Base Color'].is_linked:
                src = p.inputs['Base Color'].links[0].from_socket
                t.links.new(src, mul.inputs[0])
                t.links.new(split.outputs[0], mul.inputs[1])
                t.links.new(mul.outputs[0], p.inputs['Base Color'])
            geo, red, mix = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeMixShader')
            out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
            red.inputs[0].default_value = (1, 0, 0.6, 1)
            t.links.new(geo.outputs['Backfacing'], mix.inputs[0])
            t.links.new(p.outputs[0], mix.inputs[1])
            t.links.new(red.outputs[0], mix.inputs[2])
            t.links.new(mix.outputs[0], out.inputs[0])
        g = bpy.data.meshes.new('ground')
        g.from_pydata([(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [], [(0, 1, 2, 3)])
        go = bpy.data.objects.new('ground', g)
        s.collection.objects.link(go)
        gm = bpy.data.materials.new('ground')
        gm.use_nodes = True
        next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.16, 0.14, 0.11, 1)
        g.materials.append(gm)
        s.world = s.world or bpy.data.worlds.new('w')
        s.world.use_nodes = True
        s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.52, 0.68, 1)
        s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.9
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        sun.data.energy, sun.data.angle = 4.2, 0.01
        sun.rotation_euler = (math.radians(46), 0, math.radians(38))
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        cam.data.clip_end = 2000
        s.collection.objects.link(sun)
        s.collection.objects.link(cam)
        s.camera = cam
        self.look.mkdir(parents=True, exist_ok=True)
        from mathutils import Vector
        for v in self.views:
            name, q = v.split(':')
            a, b = (list(map(float, x.split(','))) for x in q.split('>'))
            p, t = Vector((a[0], -a[2], a[1])), Vector((b[0], -b[2], b[1]))
            cam.location = p
            cam.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()
            cam.data.sensor_fit, cam.data.angle_y = 'VERTICAL', math.radians(b[3] if len(b) > 3 else 55)
            s.render.filepath = str(self.look / f'{self.name}-{name}.png')
            bpy.ops.render.render(write_still=True)
