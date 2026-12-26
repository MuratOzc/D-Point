"""What the exporter and the baker without Blender share: stand-ins for bpy (this folder), the shape of a building, triangles with normals by angle."""
import json, math, subprocess, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent)]
import numpy as np
import lib

WORK = Path(tempfile.gettempdir()) / 'dp-landmarks'
KITS = []


def _shape(self, name, map_id, scratch=None):
    self.name, self.lod, self.parts, self.now, self.edge, self.scratch = name, 0, {}, None, 0.0, WORK
    r = subprocess.run(['node', 'art/landmarks/shapes.ts', map_id, str(WORK), name], cwd=ROOT, capture_output=True, text=True)
    assert not r.returncode, r.stderr
    self.shape = json.loads((WORK / f'{name}.json').read_text())
    self.skin = self.shape['skin']


lib.Kit.__init__ = _shape
lib.Kit.finish = lambda self, build: KITS.append((self, build))


def clip(P, n):
    m = int(np.argmax(np.abs(n))); pp = P[:, [(1, 2), (2, 0), (0, 1)][m]]; sg = 1 if n[m] > 0 else -1
    cr = lambda a, b, c: sg * ((pp[b][0] - pp[a][0]) * (pp[c][1] - pp[a][1]) - (pp[b][1] - pp[a][1]) * (pp[c][0] - pp[a][0]))
    out, left = [], list(range(len(P)))
    while len(left) > 3:
        for i in range(len(left)):
            a, b, c = left[i - 1], left[i], left[(i + 1) % len(left)]
            if cr(a, b, c) <= 1e-12 or any(cr(a, b, o) >= 0 and cr(b, c, o) >= 0 and cr(c, a, o) >= 0 for o in left if o not in (a, b, c)): continue
            out.append((a, b, c)); left.pop(i); break
        else: left.pop(0)
    return out + [tuple(left)]


def slices(by, axis, cuts):
    """The triangles of a piece between the cuts, lowest first."""
    def half(e, at, side):
        out = [[] for _ in range(5)]
        flat = np.concatenate([a.reshape(len(a), 3, -1) for a in e], 2)
        for t in flat:
            h = (t[:, :3] @ axis - at) * side
            h[abs(h) < 1e-6] = 0
            if h.max() <= 0 and (side < 0 or h.min() < 0): continue
            ring = []
            for i in range(3):
                a, b, p, q = h[i], h[(i + 1) % 3], t[i], t[(i + 1) % 3]
                if a >= 0: ring.append(p)
                if a * b < 0: ring.append(p + (q - p) * (a / (a - b)))
            for i in range(1, len(ring) - 1):
                v = np.array([ring[0], ring[i], ring[i + 1]])
                if np.linalg.norm(np.cross(v[1, :3] - v[0, :3], v[2, :3] - v[0, :3])) > 1e-8:
                    for o, a, b in zip(out, (0, 3, 6, 8, 10), (3, 6, 8, 10, 13)): o.append(v[:, a:b])
        return [np.array(o) for o in out] if out[0] else None
    rest, out = by, []
    for c in cuts:
        out.append({m: h for m, e in rest.items() if (h := half(e, c, -1))}); rest = {m: h for m, e in rest.items() if (h := half(e, c, 1))}
    return out + [rest]


def corners(parts):
    """Per piece and material: positions, normals, uv, room place."""
    res = []
    for key, p in parts.items():
        by = {}
        for v, faces, mat, uv, smooth, _b, axes, room in p['bits']:
            tri, fn = [], []
            ax = [np.array(a) for a in (axes or (lib.WORLD.x, lib.WORLD.y, lib.WORLD.z))]
            for q in faces:
                if len({tuple(np.round(v[i], 6)) for i in q}) < 3: continue
                P = v[q]; n = sum(np.cross(P[i], P[(i + 1) % len(q)]) for i in range(len(q)))
                if np.linalg.norm(n) < 1e-9: continue
                if uv is not None: t = np.array([uv[i] for i in q], float)
                else:
                    g = [abs(float(np.dot(n, a))) for a in ax]; i = g.index(max(g)); ua, va = (ax[2], ax[1]) if i == 0 else (ax[0], ax[2]) if i == 1 else (ax[0], ax[1])
                    t = np.stack([P @ ua, P @ va], 1)
                r = np.array([room[i] for i in q], float) if room is not None else np.zeros((len(q), 2))
                for f in ([(0, i, i + 1) for i in range(1, len(q) - 1)] if len(q) <= 4 else clip(P, n)):
                    f = list(f); tri.append((P[f], t[f], r[f])); fn.append(n)
            if not tri: continue
            fn = np.array(fn); un = fn / np.linalg.norm(fn, axis=1)[:, None]
            P = np.array([t[0] for t in tri]); ids = {}
            for i, f in enumerate(np.round(P, 5)):
                for c in f: ids.setdefault(tuple(c), []).append(i)
            cs = math.cos(math.radians(max(smooth, 1)))
            N = np.empty_like(P)
            for i, f in enumerate(np.round(P, 5)):
                for j, c in enumerate(f):
                    l = [o for o in ids[tuple(c)] if un[o] @ un[i] >= cs]
                    m = fn[l].sum(0); N[i, j] = m / max(np.linalg.norm(m), 1e-9)
            e = by.setdefault(mat.name, [[], [], [], [], []])
            for a, b in zip(e, (P, N, np.array([t[1] for t in tri]), np.array([t[2] for t in tri]), np.repeat(un[:, None], 3, 1))): a.append(b)
        whole = {m: [np.concatenate(a) for a in e] for m, e in by.items()}
        if not p.get('solids'): res.append((key, p['on'], whole)); continue
        for i, (q, part) in enumerate(zip(p['solids'], slices(whole, *p['cut']))):
            if part: res.append((f'{key}/{i}', [round(float(v), 3) for v in q['at'] + (0, q['size'][1] / 2, 0)], part))
    return res
