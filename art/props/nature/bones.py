"""`bones`: what the desert left of a camel. v0 on its side with the ribs up, v1 sunk into the sand. Takes its picture from the pale field of the sheet `timber`, tinted by vertex colour.

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/nature/bones.py -- <folder for previews>'
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nk  # noqa: E402
import timber  # noqa: E402
from nk import k  # noqa: E402

BONE = (1.0, 0.89, 0.68)
pale = lambda along, q: timber.SNOW((along * 0.9) % 1, 0.1 + q * 0.3)


def limb(s, points, radii, n, shade=1.0):
    """A bone through some points, closed at both ends."""
    for i in range(len(points) - 1):
        s.tube(points[i], points[i + 1], radii[i], radii[i + 1], n, pale, (), shade, 0.4, i * 0.21)


def camel(v, step, broken):
    g, s = np.random.default_rng(v * 7 + 3), nk.Soup('bones')
    sides, sunk = (5, 3, 3)[step], 0.13 if v else 0.0
    spine = [(-1.0, 0.0, 0.30), (-0.62, 0.02, 0.47), (-0.2, 0.0, 0.53), (0.24, -0.02, 0.47), (0.58, 0.0, 0.32), (0.86, 0.05, 0.13)]
    if broken:
        spine = [(x * 1.05, y + g.normal(0, 0.12), 0.05) for x, y, _ in spine]
    pick = spine if step == 0 else spine[::2] + [spine[-1]] if step == 1 else [spine[1], spine[5]]
    limb(s, [(x, y, z - sunk) for x, y, z in pick], [0.034, 0.05, 0.052, 0.045, 0.036, 0.03][:len(pick)], 4 if step == 0 else 3)
    if step == 0 and not broken:
        for i in range(13):
            a = np.interp(i / 12, np.linspace(0, 1, 6), range(6))
            j, t = min(4, int(a)), a - min(4, int(a))
            x, y, z = np.array(spine[j]) * (1 - t) + np.array(spine[j + 1]) * t
            s.tube((x, y, z - sunk), (x - 0.03, y, z - sunk + 0.10), 0.018, 0.008, 3, pale)
    ribs = (9, 6, 2)[step]
    for i in range(ribs):
        x = -0.78 + 1.18 * i / (ribs - 1)
        size = 0.72 + 0.42 * math.sin((i + 0.6) / ribs * math.pi)
        for e in (1, -1):
            if g.random() < 0.12 and step == 0:
                continue
            top = 0.30 + 0.21 * math.cos(x * 1.25) - sunk
            if broken:
                a, c = g.uniform(0, 6.28), np.array((x * 1.2 + g.normal(0, 0.12), e * g.uniform(0.1, 0.62), 0.03))
                d = np.array((math.cos(a), math.sin(a), 0)) * 0.22 * size
                side = np.array((-d[1], d[0], 0)) * 0.35
                pts = [c - d, c + side, c + d] if step < 2 else [c - d, c + d]
            else:
                pts = [(x, 0.03 * e, top), (x + 0.04, e * 0.27 * size, top - 0.03), (x + 0.08, e * 0.40 * size, top - 0.22), (x + 0.07, e * 0.33 * size, -0.05)]
                pts = pts if step == 0 else [pts[0], pts[1], pts[3]] if step == 1 else [pts[1], pts[3]]
            limb(s, pts, [0.02, 0.021, 0.018, 0.011][:len(pts)], 3 if step else 4)
    hx, hy, hz, a = 1.03, 0.10, (0.03 if broken else 0.06) - sunk * 0.3, 0.5 + v
    d, w = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
    at = lambda l, y, z: np.array((hx, hy, hz)) + d * l + w * y + np.array((0, 0, z))
    rings = [(-0.17, 0.06, 0.07, 0.05), (-0.05, 0.12, 0.10, 0.17), (0.10, 0.075, 0.07, 0.13), (0.36, 0.035, 0.04, 0.06)]
    rings = rings if step == 0 else rings[1::2]
    n = 6 if step == 0 else 4 if step == 1 else 3
    pts = [[at(l, math.cos(q / n * math.tau) * y, max(0.0, c + math.sin(q / n * math.tau) * z)) for q in range(n)] for l, y, z, c in rings]
    for r in range(len(pts) - 1):
        for q in range(n):
            j = (q + 1) % n
            s.quad([pts[r][j], pts[r + 1][j], pts[r + 1][q], pts[r][q]], [pale(0.2 + r * 0.2 + a_, b) for a_, b in ((0, (q + 1) / n), (0.2, (q + 1) / n), (0.2, q / n), (0, q / n))])
    s.quad(pts[0], [pale(0.2 + 0.05 * q, q / n) for q in range(n)])
    s.quad(pts[-1][::-1], [pale(0.2 + 0.05 * q, q / n) for q in range(n)])
    if step == 0:
        for e in (1, -1):
            s.quad([at(-0.02 + 0.045 * math.cos(q) , e * 0.118, 0.185 + 0.035 * math.sin(q)) for q in (np.arange(5) / 5 * math.tau)[::-e]], [pale(0.1, 0.1)] * 5, 0.06)
    for i in range((4, 2, 0)[step]):
        q = np.random.default_rng(v * 11 + i)
        c, a, l = np.array((q.uniform(-1.05, 0.8), (1 if i % 2 else -1) * q.uniform(0.36, 0.6), 0.03)), q.uniform(-0.8, 0.8), q.uniform(0.17, 0.27)
        e = np.array((math.cos(a), math.sin(a), 0)) * l
        limb(s, [c - e, c - e * 0.75, c + e * 0.75, c + e], [0.05, 0.026, 0.026, 0.045] if step == 0 else [0.04, 0.03, 0.03, 0.04], 5 if step == 0 else 3) if step == 0 else limb(s, [c - e, c + e], [0.035, 0.035], 3)
    o = s.build(50)
    c = np.empty(len(o.data.vertices) * 4, np.float32)
    col = o.data.color_attributes['Color'].data
    col.foreach_get('color', c)
    col.foreach_set('color', (c.reshape(-1, 4) * [*BONE, 1]).astype(np.float32).ravel())
    return o


if __name__ == '__main__':
    k.reset()
    work = Path(k.argv()[0])
    work.mkdir(parents=True, exist_ok=True)
    models = {f'v{v}{x}': [camel(v, step, bool(x)) for step in range(3)] for v in range(2) for x in ('', 'x')}
    print('[steps]', {n: [k.tris(o) for o in s] for n, s in models.items()}, flush=True)
    sheet = k.surface(bpy.data.materials.new('timber'), k.image(timber.PICTURES / 'props/timber.webp'))
    every = [o for s in models.values() for o in s]
    for o in every:
        o.data.materials.clear()
        o.data.materials.append(sheet)
    for i, o in enumerate(every):
        o.location = ((i // 3) * 2.7, -(i % 3) * 1.6, 0)
    bpy.context.view_layer.update()
    nk.look(work / 'bones', every, ((0, 20),), (1900, 800), 85, 24, (0.42, 0.3, 0.18), fit_=1.05)
    for o in every:
        o.location = (0, 0, 0)
    k.prop('bones', {n: tuple(s) for n, s in models.items()}, end=250)
