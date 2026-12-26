"""Clothes of the crew, hung on the standing man and carried by a cloth simulation into the seated pose, so that the folds are those of a man who sat down.
blender -b --factory-startup -P art/crew/cloth.py -- <folder for temporary files> [garment ...]     writes <garment>.npz"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import human as h

STEPS, MOVE, REST = 16, 48, 26
GARMENTS = {
    'trousers': dict(low=-.93, high=.30, arms=False, off=.011, grow=.045, bend=1.6, mass=.35, tight=[('waist', .24), ('ankle', .06)]),
    'jacket': dict(low=.10, high=1.2, arms=True, off=.017, grow=.06, bend=5, mass=.5, tight=[('waist', .055), ('wrist', .09), ('neck', .06)]),
    'blouse': dict(low=.10, high=1.2, arms=True, off=.013, grow=.055, bend=1.5, mass=.3, tight=[('waist', .05), ('wrist', .08), ('neck', .05)]),
}


def mesh(name, v, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], [list(f) for f in faces])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def finer(v, faces, w):
    """One step of Catmull and Clark; weights go the same way."""
    ob = mesh('t', v, faces)
    m = ob.modifiers.new('s', 'SUBSURF')
    m.levels, m.boundary_smooth = 1, 'PRESERVE_CORNERS'
    for i in range(w.shape[1]):
        if (w[:, i] > 0).any():
            g = ob.vertex_groups.new(name=str(i))
            for k in np.flatnonzero(w[:, i]):
                g.add([int(k)], float(w[k, i]), 'REPLACE')
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    names = [int(g.name) for g in ob.vertex_groups]
    nv = np.array([x.co for x in me.vertices])
    nw = np.zeros((len(nv), w.shape[1]))
    for x in me.vertices:
        for g in x.groups:
            nw[x.index, names[g.group]] = g.weight
    nf = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob)
    return nv, nf, nw / np.maximum(nw.sum(1, keepdims=True), 1e-9)


def normals(v, faces):
    n = np.zeros_like(v)
    q = np.array([f if len(f) == 4 else (*f, f[2]) for f in faces])
    c = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])
    for k in range(4):
        np.add.at(n, q[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def travel(ob, shapes):
    """Absolute shape keys, one after the other over MOVE frames."""
    ob.shape_key_add(name='0', from_mix=False)
    for i, s in enumerate(shapes[1:]):
        k = ob.shape_key_add(name=str(i + 1), from_mix=False)
        k.data.foreach_set('co', s.astype(np.float32).ravel())
    keys = ob.data.shape_keys
    keys.use_relative = False
    a, b = keys.key_blocks[0].frame, keys.key_blocks[-1].frame
    for k in keys.key_blocks:
        k.interpolation = 'KEY_LINEAR'
    for f in range(MOVE + 1):
        t = f / MOVE
        keys.eval_time = a + (b - a) * t * t * (3 - 2 * t)
        keys.keyframe_insert('eval_time', frame=f + 1)


def make(base, man, name, g, tmp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.gravity = (0, -9.81, 0)
    path = [h.seated(man).share(i / (STEPS - 1)) for i in range(STEPS)]
    j = man.j
    top, foot = j[h.AT['neck_01']][1], -j[h.AT['foot_l']][1]
    part = lambda y: np.where(y > 0, y / top, y / foot)
    tights = [[a for a, _ in base.faces[f]] for f in base.groups['helper-tights']]
    elbow, wrist = (j[h.AT[n]] for n in ('lowerarm_l', 'hand_l'))
    arm = lambda p: (p * np.where(p[:, :1] < 0, (-1, 1, 1), (1, 1, 1)) - elbow) @ (wrist - elbow) / ((wrist - elbow) @ (wrist - elbow))
    y, a = part(man.v[:, 1]), arm(man.v)
    body_w = man.w[:, [i for i, n in enumerate(h.NAMES) if any(q in n for q in ('arm', 'hand', '0'))]].sum(1)
    in_arm = man.w[:, [i for i, n in enumerate(h.NAMES) if 'upperarm' in n or 'lowerarm' in n or 'hand' in n]].sum(1) > .5
    keep = (y > g['low']) & (y < g['high']) & (g['arms'] | ~in_arm)
    keep |= g['arms'] & in_arm & (a < .99)
    keep &= ~(in_arm & (a > .99))
    faces = [f for f in tights if all(keep[q] for q in f)]
    used = np.unique(np.concatenate(faces))
    to = {int(q): i for i, q in enumerate(used)}
    faces = [tuple(to[q] for q in f) for f in faces]
    v, w = man.v[used], man.w[used]
    assert w.sum(1).min() > .5, 'tights without weights'
    v, faces, w = finer(v, faces, w)
    n = normals(v, faces)
    y, a = part(v[:, 1]), arm(v)
    on_arm = w[:, [i for i, q in enumerate(h.NAMES) if 'lowerarm' in q or 'hand' in q]].sum(1) > .5
    edge = {'waist': np.abs(y - (g['low'] if g['arms'] else g['high'])), 'neck': np.where(on_arm | (np.abs(v[:, 0]) > .16), 9, g['high'] - y) if g['high'] < 1 else np.full(len(v), 9.), 'ankle': np.abs(y - g['low']), 'wrist': np.where(on_arm, .99 - a, 9)}
    if 'neck' in dict(g['tight']):
        rim = open_edge(faces, len(v))
        e = v[rim & (y > .7) & ~on_arm]
        edge['neck'] = np.min(np.linalg.norm(v[:, None] - e[None], axis=2), 1) / top
    pin, held = np.zeros(len(v)), np.zeros(len(v))
    for band, wide in g['tight']:
        d = np.where(on_arm & (band == 'waist'), 9, edge[band])
        pin = np.maximum(pin, np.clip((wide - d) / (wide * .35), 0, 1))
        held = np.maximum(held, np.clip(1.5 - d / wide, 0, 1))
    wide = v + n * (g['off'] * (1 - .6 * held))[:, None]
    body_f = [[a for a, _ in base.faces[f]] for f in base.groups['body']]
    skin = mesh('body', man.v, body_f)
    travel(skin, [p.skin(man.v, man.w) for p in path])
    c = skin.modifiers.new('c', 'COLLISION')
    skin.collision.thickness_outer, skin.collision.cloth_friction = .004, 12
    ob = mesh(name, wide, faces)
    travel(ob, [p.skin(wide, w) for p in path])
    vg = ob.vertex_groups.new(name='pin')
    for i in np.flatnonzero(pin):
        vg.add([int(i)], float(pin[i]), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH')
    s, k = m.settings, m.collision_settings
    s.quality, s.mass, s.air_damping = 8, g['mass'], 2
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness, s.bending_stiffness, s.bending_damping = 8, g['bend'], .8
    s.shrink_min = s.shrink_max = -g['grow']
    s.vertex_group_mass, s.pin_stiffness = 'pin', 4
    k.collision_quality, k.distance_min = 3, .004
    k.use_self_collision, k.self_distance_min, k.self_friction = True, .0035, 2
    m.point_cache.frame_start, m.point_cache.frame_end = 1, MOVE + REST
    for f in range(1, MOVE + REST + 1):
        sc.frame_set(f)
        if f % 10 == 0:
            print(name, 'frame', f, flush=True)
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    co = np.empty(len(e.data.vertices) * 3, np.float32)
    e.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3).astype(float)
    co = calm(co, faces)
    print(name, len(co), 'points, stretched to', np.abs(co - path[-1].skin(wide, w)).max().round(3), 'pinned', int((pin > .5).sum()))
    q = np.array([f if len(f) == 4 else (*f, f[2]) for f in faces])
    np.savez(tmp / f'{name}.npz', v=co, f=q, w=w, held=held, rest=wide, y=y, a=np.where(on_arm, a, 0))


def calm(v, faces, turns=14):
    """Smooths where the cloth has crumpled into itself and leaves the honest folds alone."""
    e = np.unique(np.sort(np.array([(f[i], f[(i + 1) % len(f)]) for f in faces for i in range(len(f))]), 1), axis=0)
    rim = open_edge(faces, len(v))
    count = np.bincount(e.ravel(), minlength=len(v))[:, None]

    def mean(x):
        s = np.zeros_like(x)
        np.add.at(s, e[:, 0], x[e[:, 1]])
        np.add.at(s, e[:, 1], x[e[:, 0]])
        return s / count
    for _ in range(turns):
        n = normals(v, faces)
        rough = np.zeros(len(v))
        bend = 1 - np.einsum('ij,ij->i', n[e[:, 0]], n[e[:, 1]])
        np.maximum.at(rough, e[:, 0], bend)
        np.maximum.at(rough, e[:, 1], bend)
        rough = np.maximum(rough, mean(rough[:, None])[:, 0] * 1.2)
        k = np.clip((rough - .22) / .45, 0, .8)
        k[rim] = 0
        v = v + (mean(v) - v) * k[:, None]
    return v


def open_edge(faces, n):
    from collections import Counter
    c = Counter(tuple(sorted((f[i], f[(i + 1) % len(f)]))) for f in faces for i in range(len(f)))
    out = np.zeros(n, bool)
    for (a, b), k in c.items():
        if k == 1:
            out[a] = out[b] = True
    return out


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    base = h.Base()
    man = h.Man(base, h.MEN['hale']['shape'], h.MEN['hale']['tall'])
    for name in args[1:] or GARMENTS:
        make(base, man, name, GARMENTS[name], Path(args[0]))
