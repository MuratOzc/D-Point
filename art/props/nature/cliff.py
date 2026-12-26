"""Rock that stands out of steep ground: `crag`, four looks on one sheet, each with a plain back that stands in the hill, baked from the scans of fetch.py. The front looks at -Y.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/cliff.py -- <scans> <folder for previews>'
"""
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
from nk import k  # noqa: E402

STEPS = (640, 180, 38)
LOOKS = (('namaqualand_cliff_01', (6.0, 2.2, 3.6)), ('rock_face_01', (4.2, 1.8, 3.4)), ('namaqualand_cliff_01', (-9.0, 2.8, 3.8)), ('mountainside', (5.4, 2.4, 4.6)))
BACK = 0.9
BOX = (6.0, 2.4, 3.6)


def face(scans, i, name, half):
    """A scan set into its box, and the light shell that takes its pictures."""
    high = k.join(nk.scan(scans, name), f'crag{i}_scan')
    for m in {m for m in high.data.materials if m}:
        nk.grade(m, 0.2, 0.3, (1, 0.975, 0.93))
    if half[0] < 0:
        high.data.flip_normals()
    nk.soft(high)
    p = nk.coords(high)
    lo, size = p.min(0), np.ptp(p, axis=0)
    nk.put(high, (p - lo - size * [0.5, 0, 0]) / size * [2 * half[0], 2 * half[1], 2 * half[2]] - [0, half[1], 0])
    low = nk.lower(high, f'crag{i}', STEPS[0] - 90)
    low.data.materials.clear()
    return high, nk.charts(low, [(0, -1, 0.15), (-1, -0.25, 0.1), (1, -0.25, 0.1), (0, -0.2, 1)], small=0.06)


def rooted(ob, half):
    """Pulls the open edge into the hill, so that no gap shows behind it."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uv = bm.loops.layers.uv.active
    rim = [e for e in bm.edges if e.is_boundary]
    was = {v: next(l[uv].uv.copy() for l in v.link_loops) for e in rim for v in e.verts}
    made = bmesh.ops.extrude_edge_only(bm, edges=rim)['geom']
    old = {tuple(np.round(v.co, 6)): c for v, c in was.items()}
    new = [g for g in made if isinstance(g, bmesh.types.BMVert)]
    back = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)['faces']
    bmesh.ops.triangulate(bm, faces=back)
    faces = {f for v in new for f in v.link_faces}
    for f in faces:
        for l in f.loops:
            l[uv].uv = old[tuple(np.round(l.vert.co, 6))]
    for v in new:
        v.co.x *= 0.93
        v.co.y += half[1] * BACK
        v.co.z = half[2] + (v.co.z - half[2]) * 0.93
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def coarser(ob, name, tris):
    o = k.copy(ob, name)
    if k.tris(o) > tris:
        k.modifier(o, 'DECIMATE', ratio=tris / k.tris(o))
        nk.normals_from(ob, o)
    return o


def main():
    k.reset()
    scans, work = k.argv()
    work = Path(work)
    work.mkdir(parents=True, exist_ok=True)
    pairs = [face(scans, i, *look) for i, look in enumerate(LOOKS)]
    nk.pack([low for _, low in pairs])
    got = nk.bake([([high], low) for high, low in pairs], 0.45, 1.6)
    k.sheets('crag', **got)
    made = {}
    for i, (_, low) in enumerate(pairs):
        whole = nk.soft(rooted(low, LOOKS[i][1]))
        made[f'v{i}'] = [coarser(whole, f'v{i}_step{n}', t) for n, t in enumerate(STEPS)]
    print('[steps]', {n: [k.tris(o) for o in s] for n, s in made.items()}, flush=True)
    every = [o for s in made.values() for o in s]
    nk.show(got, *every)
    for step in range(3):
        x, line = 0, []
        for (_, half), s in zip(LOOKS, made.values()):
            s[step].location = (x + abs(half[0]), 0, 0)
            x += abs(half[0]) * 2 + 1.5
            line.append(s[step])
        bpy.context.view_layer.update()
        nk.look(work / f'crag{step}', line, ((-16, 6),), (1900, 420), 85, 24)
        for o in line:
            o.location = (0, 0, 0)
    sheet = bpy.data.materials.new('crag')
    for o in every:
        o.data.materials.clear()
        o.data.materials.append(sheet)
    for (_, half), s in zip(LOOKS, made.values()):
        for o in s:
            nk.put(o, nk.coords(o) * BOX / np.abs(half))
    k.prop('crag', {n: tuple(s) for n, s in made.items()}, end=2600, size=[[BOX[0], BOX[2], BOX[1]]])


if __name__ == '__main__':
    main()
