"""Dead wood: `stump` (3 looks) and `log` (3 looks), whole and driven over, on one sheet, `deadwood`. Needs the scans of fetch.py, which are only baked from.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/deadwood.py -- <scans> <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402

STUMP, LOG = (0.62, 0.62, 0.33), (3.2, 0.36, 0.34)
BODIES = {'s0': ('tree_stump_01', STUMP, 0.085, 420), 's1': ('tree_stump_02', STUMP, 0.085, 420), 'l0': ('dead_tree_trunk', LOG, 0.1, 460)}


def splinters():
    """Wood that was inside: pale, long fibres, darker towards the bark."""
    m, t, b, add = nk.new_material('inside')
    p = add('ShaderNodeTexCoord').outputs[3]
    grain = add('ShaderNodeTexNoise', {'Vector': add('ShaderNodeVectorMath', {0: p, 1: (90.0, 90.0, 5.0)}, operation='MULTIPLY').outputs[0], 'Scale': 1.0, 'Detail': 4.0}).outputs[0]
    big = add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 3.0, 'Detail': 4.0}).outputs[0]
    c = nk.mix(add, nk.ramp(add, grain, 0.35, 0.68), (0.15, 0.092, 0.045, 1), (0.36, 0.25, 0.14, 1))
    t.links.new(nk.mix(add, nk.math_(add, 'MULTIPLY', nk.ramp(add, big, 0.45, 0.7), 0.6), c, (0.10, 0.068, 0.04, 1)), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.86
    t.links.new(add('ShaderNodeBump', {'Strength': 0.8, 'Distance': 0.015, 'Height': grain}).outputs[0], b.inputs['Normal'])
    return m


def body(folder, name, scan, box, bright, tris):
    high = k.join(nk.scan(folder, scan), f'{name}_scan')
    for m in {m for m in high.data.materials if m}:
        nk.grade(m, bright, 0.8, (1, 0.95, 0.86))
    nk.soft(nk.fit(high, box, (0,), 1.55))
    nk.put(high, nk.coords(high) - [0, 0, 0.05])
    low = nk.drop_bottom(nk.lower(high, name, tris), -0.02, -0.8)
    low.data.materials.clear()
    return high, nk.charts(low, small=0.03)


def turned(ob, name, flip, size=(1, 1, 1)):
    o = k.copy(ob, name)
    nk.put(o, nk.coords(o) * [-1 if flip else 1, -1 if flip else 1, 1] * size)
    return o


def stages(ob, name, budget):
    out = []
    for n, most in enumerate(budget):
        o = k.copy(ob, f'{name}_step{n}')
        if k.tris(o) > most:
            k.modifier(o, 'DECIMATE', ratio=most / k.tris(o))
            nk.normals_from(ob, o)
        out.append(o)
    return out


def crushed(ob, frame, name, seed, box, budget):
    """Pressed flat by a tank: pieces along the grain, spread out."""
    flat = nk.put(k.copy(ob, f'{name}_flat'), nk.coords(ob) * [1.04, 1.4, 0.42])
    g, many = np.random.default_rng(seed), 6 if box[0] < 1 else 7
    parts = sorted(nk.break_up(ob, frame, seed, many, 0.8), key=lambda o: -np.prod(np.ptp(nk.coords(o), axis=0)))
    out = []
    for o in parts:
        p = nk.coords(o)
        c = p.mean(0)
        a = g.normal(0, 0.35)
        m = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
        q = (p - c) @ m.T * [1, 1.1, 0.5]
        nk.put(o, q + [c[0] * 1.08, c[1] * 1.5 + g.normal(0, 0.12), -q[:, 2].min() - 0.06])
        out.append(k.smooth(o, 38))
    whole = k.join(out, f'{name}_whole')
    steps = [*stages(whole, name, budget[:2]), stages(flat, f'{name}_far', budget[2:])[0]]
    for o in (whole, flat):
        bpy.data.objects.remove(o)
    return steps


k.reset()
scans, work = k.argv()[0], Path(k.argv()[1])
work.mkdir(parents=True, exist_ok=True)
pairs = {n: body(scans, n, *b) for n, b in BODIES.items()}
inside_high, inside_low = nk.swatch('inside', 0.8, 0.8, splinters())
lows = [low for _, low in pairs.values()] + [inside_low]
nk.pack(lows, weights=(1.25, 1.25, 1.1, 0.9))
got = nk.bake([([h], low) for h, low in pairs.values()] + [([inside_high], inside_low)], 0.1, 0.5, samples=40)
k.sheets('deadwood', **got)
frame, low = nk.frame_of(inside_low), {n: p[1] for n, p in pairs.items()}
nk.straight(low['l0'], 0.05)
looks = {'stump': (('s0', False, (1, 1, 1)), ('s1', False, (1, 1, 1)), ('s0', True, (0.86, 0.9, 1.12))), 'log': (('l0', False, (1, 1, 1)), ('l0', True, (0.88, 1.12, 1.1)), ('l0', False, (0.8, 0.86, 0.84)))}
models = {}
for kind, rows in looks.items():
    box, budget = (STUMP, (420, 160, 36)) if kind == 'stump' else (LOG, (640, 190, 36))
    models[kind] = {}
    for v, (name, flip, size) in enumerate(rows):
        o = turned(low[name], f'{kind}{v}', flip, size)
        models[kind][f'v{v}x'] = crushed(k.copy(o, f'{kind}{v}_break'), frame, f'{kind}{v}x', 30 + v, box, budget)
        models[kind][f'v{v}'] = stages(o, f'{kind}{v}', budget)
every = [o for m in models.values() for s in m.values() for o in s]
print('[steps]', {f'{kind} {v}': [k.tris(o) for o in s] for kind, m in models.items() for v, s in m.items()}, flush=True)
nk.show(got, *every)
for step in range(3):
    line, x = [], 0
    for kind, m in models.items():
        for i, s in enumerate(m.values()):
            w = float(np.ptp(nk.coords(s[step])[:, 0]))
            s[step].location = (x + w / 2, (i % 2) * (1.6 if kind == 'stump' else 1.9), 0)
            x += (w + 0.4) * (i % 2)
            line.append(s[step])
    bpy.context.view_layer.update()
    nk.look(work / f'deadwood{step}', line, ((0, 16),), (1900, 420), 85, 24, fit_=1.05)
    for o in line:
        o.location = (0, 0, 0)
sheet = bpy.data.materials.new('deadwood')
for o in every:
    o.data.materials.clear()
    o.data.materials.append(sheet)
for kind, m in models.items():
    k.prop(kind, {v: tuple(s) for v, s in m.items()}, end=350 if kind == 'stump' else 700)
