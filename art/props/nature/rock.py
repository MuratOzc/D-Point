"""Rocks: v0 to v4 bare, v5 to v9 with moss and with grass at the foot, v<n>x what a shell or a tank leaves of them. Needs the scans of fetch.py, which are only baked from.
Two sheets with three stones each; the ten looks are put together from these.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/rock.py -- bake <a|b> <scans> <folder for work>'
pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/rock.py -- join <folder for work>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402

BOX = (1.15, 1.0, 0.78)
GROUND = 0.35 * BOX[2]
STEPS = (780, 200, 40)
STONES = {'a': (('namaqualand_boulder_03', None), ('namaqualand_boulder_04', None), ('boulder_01', None)), 'b': (('rock_moss_set_02', 'rock11'), ('rock_moss_set_02', 'rock13'), ('rock_moss_set_02', 'rock12'))}
FIRST = {'a': 0, 'b': 5}
PAIR = ((1, (0.93, 0.8, 0.78), (0.22, 0.2), 1, True, 0.68), (2, (0.58, 0.5, 0.42), (-0.57, -0.5), 1, False, 0.32))
GROUP = ((2, (0.86, 0.72, 0.74), (-0.29, 0.28), 0, True, 0.52), (0, (0.6, 0.52, 0.5), (0.55, -0.48), 1, False, 0.3), (1, (0.42, 0.36, 0.33), (-0.55, -0.64), 0, True, 0.18))
LOOKS = {
    'a': (((0, BOX, (0, 0), 0, False, 1),), ((1, BOX, (0, 0), 0, False, 1),), ((2, BOX, (0, 0), 0, False, 1),), PAIR, GROUP),
    'b': (((0, BOX, (0, 0), 0, False, 1),), ((1, BOX, (0, 0), 0, False, 1),), ((0, (0.98, 0.86, 0.78), (0.17, -0.14), 1, True, 0.7), (2, (0.62, 0.5, 0.42), (-0.52, 0.5), 0, False, 0.3)), PAIR, GROUP),
}


def stone(folder, i, scan, part, mossy):
    """One scan, set into the box of a rock, and the light body that takes its pictures."""
    obs = nk.scan(folder, scan, part and (part,))
    high = k.join(obs, f'stone{i}_scan')
    for m in {m for m in high.data.materials if m}:
        c = nk.grade(m, 0.13 if mossy else 0.2, 0.75 if mossy else 0.36, (1, 1, 1) if mossy else (1, 0.965, 0.88))
        if mossy:
            moss(m, c)
    nk.soft(nk.fit(high, BOX, (-10, 0, 10), 1.15))
    low = nk.drop_bottom(nk.lower(high, f'stone{i}', 660), GROUND - 0.2, -0.55)
    low.data.materials.clear()
    return high, nk.charts(low)


def moss(mat, col):
    """Cushions of moss where rain stays: on what looks up, in patches, thinner towards the edge."""
    t, b, add = nk.nodes(mat)
    p, up = add('ShaderNodeTexCoord').outputs[3], add('ShaderNodeSeparateXYZ', {0: add('ShaderNodeNewGeometry').outputs['Normal']}).outputs[2]
    big = add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 2.1, 'Detail': 5.0, 'Roughness': 0.62}).outputs[0]
    fine = add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 46.0, 'Detail': 4.0}).outputs[0]
    on = nk.ramp(add, nk.math_(add, 'ADD', nk.math_(add, 'ADD', nk.math_(add, 'MULTIPLY', up, 0.42), big), nk.math_(add, 'MULTIPLY', fine, 0.22)), 0.86, 0.95)
    green = nk.mix(add, nk.ramp(add, fine, 0.3, 0.72), (0.028, 0.038, 0.011, 1), (0.098, 0.112, 0.034, 1))
    t.links.new(nk.mix(add, on, col, green), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    old = b.inputs['Normal'].links[0].from_socket
    t.links.new(add('ShaderNodeBump', {'Strength': 0.8, 'Distance': 0.02, 'Height': nk.math_(add, 'MULTIPLY', on, nk.math_(add, 'ADD', fine, 0.8)), 'Normal': old}).outputs[0], b.inputs['Normal'])


def fresh(bright):
    """Stone that lay inside: a little lighter than the skin, clean, with grain and a few cracks."""
    m, t, b, add = nk.new_material('fresh')
    p = add('ShaderNodeTexCoord').outputs[3]
    big = add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 2.4, 'Detail': 9.0, 'Roughness': 0.68}).outputs[0]
    fine = add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 38.0, 'Detail': 5.0, 'Roughness': 0.7}).outputs[0]
    crack = nk.ramp(add, add('ShaderNodeTexVoronoi', {'Vector': add('ShaderNodeVectorMath', {0: p, 1: add('ShaderNodeTexNoise', {'Vector': p, 'Scale': 5.0}).outputs[1]}).outputs[0], 'Scale': 2.6}, feature='DISTANCE_TO_EDGE').outputs[0], 0.0, 0.03)
    c = nk.mix(add, nk.ramp(add, big, 0.3, 0.7), tuple(bright * v for v in (0.74, 0.65, 0.5)) + (1,), tuple(bright * v for v in (1.32, 1.17, 0.92)) + (1,))
    c = nk.mix(add, nk.math_(add, 'MULTIPLY', nk.ramp(add, fine, 0.35, 0.7), 0.5), c, tuple(bright * v for v in (0.56, 0.49, 0.42)) + (1,))
    t.links.new(nk.mix(add, crack, tuple(bright * v for v in (0.3, 0.26, 0.22)) + (1,), c), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.86
    h = nk.math_(add, 'ADD', nk.math_(add, 'ADD', big, nk.math_(add, 'MULTIPLY', fine, 0.16)), nk.math_(add, 'MULTIPLY', crack, 0.12))
    t.links.new(add('ShaderNodeBump', {'Strength': 0.9, 'Distance': 0.09, 'Height': h}).outputs[0], b.inputs['Normal'])
    return m


def turf():
    """Colours for grass: straw and green side by side, dark at the root."""
    m, t, b, add = nk.new_material('turf')
    x, _, z = add('ShaderNodeSeparateXYZ', {0: add('ShaderNodeTexCoord').outputs[3]}).outputs
    n = add('ShaderNodeTexNoise', {'W': nk.math_(add, 'MULTIPLY', x, 60.0), 'Detail': 2.0}, noise_dimensions='1D').outputs[0]
    up = nk.ramp(add, z, 0.0, 0.5)
    green = nk.mix(add, up, (0.03, 0.045, 0.016, 1), (0.125, 0.165, 0.05, 1))
    straw = nk.mix(add, up, (0.055, 0.045, 0.022, 1), (0.3, 0.25, 0.12, 1))
    t.links.new(nk.mix(add, nk.ramp(add, n, 0.42, 0.62), green, straw), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.8
    return m


def skirt(rock, seed, count):
    """Roots for grass round the foot of a rock, thicker in some places than in others: (x, y, z, outward angle)."""
    g = np.random.default_rng(seed)
    clumps, out = g.uniform(0, math.tau, 8), []
    while len(out) < count:
        t = g.choice(clumps) + g.normal(0, 0.15) if g.random() < 0.85 else g.uniform(0, math.tau)
        r, = nk.foot(rock, GROUND + 0.02, [t])
        if r:
            r += g.uniform(-0.03, 0.05)
            out.append((r * math.cos(t), r * math.sin(t), GROUND - 0.08, t))
    return out


def rubble(rock, frame, seed):
    """The rock in pieces, spread out and half sunk, as three steps."""
    g = np.random.default_rng(seed)
    parts = sorted(nk.break_up(rock, frame, seed, 9), key=lambda o: -np.prod(np.ptp(nk.coords(o), axis=0)))
    small = []
    for i, o in enumerate(parts):
        a, r = i * 2.4 + g.uniform(-0.3, 0.3), 0.98 * math.sqrt((i + 0.15) / len(parts))
        if i > 2:
            s = k.copy(o, f'{o.name}_bit')
            k.modifier(s, 'DECIMATE', ratio=min(1, 16 / k.tris(s)))
            nk.lie(s, 1.12 * math.cos(a + 1.1) * g.uniform(0.5, 1.05), math.sin(a + 1.1) * g.uniform(0.5, 1.05), GROUND, g.uniform(0, 6), 0.2, g.normal(0, 0.4), 0.33)
            small.append(s)
        nk.lie(o, 1.15 * r * math.cos(a), r * math.sin(a), GROUND, g.uniform(0, 6), 0.33 if i > 1 else 0.42, g.normal(0, 0.16), 0.9 if i > 1 else 0.8)
    steps = []
    for n, (many, budget) in enumerate(((parts + small, STEPS[0] - 20), (parts, STEPS[1]), (parts[:4], STEPS[2] - 6))):
        new = []
        for o in many:
            c = k.copy(o, f'{o.name}_{n}')
            share = max(8, budget * k.tris(o) / sum(k.tris(q) for q in many))
            if k.tris(c) > share:
                k.modifier(c, 'DECIMATE', ratio=share / k.tris(c))
            new.append(k.smooth(c, 38))
        steps.append(k.join(new, f'rubble{n}'))
    return steps


def own_normals(o):
    """Freezes the shading of a mesh so that it survives joining."""
    o.data.normals_split_custom_set([n.vector[:] for n in o.data.corner_normals])
    return o


def upright(o):
    """Grass takes the light of the ground it stands on."""
    v = nk.coords(o)
    n = np.c_[v[:, :2] * 0.45, np.full(len(v), 1.0)]
    o.data.normals_split_custom_set_from_vertices([tuple(q) for q in n / np.linalg.norm(n, axis=1)[:, None]])
    return o


def look_of(name, stones, plan, frame, seed):
    """Three steps of one look; the coarse ones shade like the fine one."""
    whole = []
    for i, box, at, turns, mirrored, share in plan:
        o = k.copy(stones[i], f'{name}_{i}')
        p = nk.coords(o) * np.array(box) / BOX * [-1 if turns % 2 else 1, -1 if turns % 2 else 1, 1] * [-1 if mirrored else 1, 1, 1]
        nk.put(o, p + [*at, 0])
        if mirrored:
            o.data.flip_normals()
        whole.append((o, share))
    grass = (95, 18, 0) if frame is not None else (0, 0, 0)
    steps = []
    for n, budget in enumerate(STEPS):
        parts = []
        for o, share in whole:
            c, want = k.copy(o, f'{o.name}_{n}'), (budget - 2 * grass[n]) * share
            if k.tris(c) > want:
                k.modifier(c, 'DECIMATE', ratio=want / k.tris(c))
                nk.normals_from(o, c)
            else:
                own_normals(c)
            parts.append(c)
        if grass[n]:
            parts.append(upright(nk.blades('grass', skirt(whole[0][0], seed, grass[n]), frame, seed, (0.16, 0.42), 0.016 if n == 0 else 0.04, 1)))
        steps.append(k.join(parts, f'{name}_step{n}'))
    for o, _ in whole:
        bpy.data.objects.remove(o)
    return steps


def parade(path, obs, turn=20, lift=8):
    """All looks of one kind of step side by side."""
    for i, o in enumerate(obs):
        o.rotation_mode, o.location, o.rotation_euler = 'XYZ', (i * 2.9, 0, 0), (0, 0, math.radians(turn))
    bpy.context.view_layer.update()
    nk.look(path, obs, ((0, lift),), (1900, 400), 85, 24, z=GROUND, fit_=1.2)
    for o in obs:
        o.location, o.rotation_euler = (0, 0, 0), (0, 0, 0)


def bake(letter, scans, work):
    mossy = letter == 'b'
    pairs = [([h], low) for h, low in (stone(scans, i, *s, mossy) for i, s in enumerate(STONES[letter]))]
    fresh_high, fresh_low = nk.swatch('fresh', 1.7, 1.7, fresh(0.13 if mossy else 0.2))
    more = [([fresh_high], fresh_low)]
    if mossy:
        turf_high, turf_low = nk.swatch('turf', 0.3, 0.5, turf())
        more.append(([turf_high], turf_low))
    nk.pack([low for _, low in pairs + more])
    got = nk.bake(pairs + more, 0.12, 0.8)
    k.sheets('rock', **got, letter=letter)
    inner, grass = nk.frame_of(fresh_low), nk.frame_of(turf_low) if mossy else None
    stones = [low for _, low in pairs]
    made = {}
    for i, plan in enumerate(LOOKS[letter]):
        name = f'v{FIRST[letter] + i}'
        made[name] = look_of(name, stones, plan, grass, 40 + FIRST[letter] + i)
        left = rubble(k.copy(stones[plan[0][0]], f'{name}_break'), inner, 60 + FIRST[letter] + i)
        for n, o in enumerate(left):
            o.name = o.data.name = f'{name}x_step{n}'
        made[f'{name}x'] = left
    print('[steps]', {n: [k.tris(o) for o in s] for n, s in made.items()}, flush=True)
    every = [o for s in made.values() for o in s]
    nk.show(got, *every)
    whole, broken = [s for n, s in made.items() if n[-1] != 'x'], [s for n, s in made.items() if n[-1] == 'x']
    for step, obs, turn, lift in (('1near', [s[0] for s in whole], 20, 8), ('2back', [s[0] for s in whole], 200, 8), ('3mid', [s[1] for s in whole], 20, 8), ('4far', [s[2] for s in whole], 20, 8), ('5broken', [s[0] for s in broken], 20, 16), ('6brokenfar', [s[2] for s in broken], 20, 16)):
        parade(work / f'{letter}{step}', obs, turn, lift)
    sheet = bpy.data.materials.new(letter)
    for o in every:
        o.data.materials.clear()
        o.data.materials.append(sheet)
    bpy.data.libraries.write(str(work / f'{letter}.blend'), set(every), compress=True)


def join(work):
    for letter in STONES:
        with bpy.data.libraries.load(str(work / f'{letter}.blend')) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            bpy.context.scene.collection.objects.link(o)
    models = {t: tuple(bpy.data.objects[f'{t}_step{i}'] for i in range(3)) for n in range(10) for t in (f'v{n}', f'v{n}x')}
    for n in range(10):
        nk.seat(models[f'v{n}'], BOX, GROUND)
    for step, i, turn, lift in (('near', 0, 20, 4), ('back', 0, 200, 4), ('mid', 1, 20, 4)):
        parade(work / f'seat_{step}', [models[f'v{n}'][i] for n in range(10)], turn, lift)
    k.prop('rock', models, end=900, sheets=2, size=[[BOX[0], BOX[2], BOX[1]]])


k.reset()
job, *rest = k.argv()
if job == 'bake':
    Path(rest[2]).mkdir(parents=True, exist_ok=True)
    bake(rest[0], rest[1], Path(rest[2]))
else:
    join(Path(rest[0]))
