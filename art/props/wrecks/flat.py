"""What a tank leaves of a wreck. `flattened` puts a baked model under the press of civil's library; `Heavy` takes it apart instead: plates stay straight between sharp folds, and turret, gun, wheels and track lie about whole."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / 'civil')]
import lib as L  # noqa: E402
from wk import *  # noqa: F403,E402


def far_step(near, v, kind, most):
    """A closed lump in the colours of the sheet."""
    sheet = near.data.materials[0].name
    return L.far_wreck(near, f'v{v}x_lod2', most, kind if sheet == 'a' else f'{kind}_{sheet}')


def run_over(ob, v, height, limits, kind):
    """The three steps of v<v>x. Skin and lining lose their triangles apart, so that neither shows through the other."""
    flat = k.modifier(k.copy(ob, 'flat'), 'TRIANGULATE')
    a, inner = L.plain(flat, 0), np.empty(len(flat.data.polygons), np.int32)
    flat.data.attributes['lining'].data.foreach_get('value', inner)
    bpy.data.objects.remove(flat)
    a.pid = inner
    a = L.divide(a, 0.13)
    a = L.press(a, np.array(['shell', 'shell'])[a.pid], height, v)
    out = []
    for i, n in enumerate(limits[:2]):
        obs = [shrink(L.to_object(b, 'press', [ob.data.materials[0]], np.zeros(len(b.p), int), False), int(n * share)) for b, share in ((a.pick(a.pid == 0), 0.70 if inner.any() else 0.86), (a.pick(a.pid == 1), 0.16)) if len(b.p)]
        if len(obs) > 1:
            tuck_under(obs[1], obs[0], L.tuck)
        out.append(close(k.smooth(k.join(obs, f'v{v}x_lod{i}'), 32 if i == 0 else 50), n))
    return out + [far_step(out[0], v, kind, limits[2])]


def left_under(v, high=0.34):
    return lambda x, y: high + 0.05 * np.sin(x * 2.3 + v) + 0.04 * np.sin(y * 4 + v)


def flattened(kind, high, most=None):
    """For `deliver`: every look of a kind once more, about `high` metres high."""
    return lambda models: {f'{m}x': run_over(steps[0], int(m[1:]), left_under(int(m[1:]), high), most or k.budget(kind), kind) for m, steps in models.items()}


def sliced(a, co, no):
    """The triangles cut along a plane."""
    d = (a.p - np.asarray(co, float)) @ np.asarray(no, float)
    d[np.abs(d) < 1e-5] = 0
    over = d > 0
    cross = (d.min(1) < 0) & (d.max(1) > 0)
    if not cross.any():
        return a
    b, d, over = a.pick(cross), d[cross], over[cross]
    first = np.where(over.sum(1) == 1, over.argmax(1), (~over).argmax(1))
    r, i, j = np.arange(len(first)), (first + 1) % 3, (first + 2) % 3
    s, t = (d[r, first] / (d[r, first] - d[r, q]) for q in (i, j))
    made = []
    for c in (b.p, b.n, b.uv):
        A, B, C = c[r, first], c[r, i], c[r, j]
        P, S_ = A + (B - A) * s[:, None], A + (C - A) * t[:, None]
        made.append([np.stack(q, 1) for q in ((A, P, S_), (P, B, C), (P, C, S_))])
    return L.cat([a.pick(~cross)] + [L.Arr(made[0][q], made[1][q], made[2][q], b.pid) for q in range(3)])


def facing(a):
    n = np.cross(a.p[:, 1] - a.p[:, 0], a.p[:, 2] - a.p[:, 0])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def folded(a, steps, seams, inner=1.0):
    """Presses a hollow body together. steps = (height before, height after, how far the sides go out there): straight in between, one sharp fold at each. seams = (x, y, degrees, slope): lines on the plan where the plates break. inner = lower and narrower, for what lies under the skin."""
    for z, _, _ in steps[1:-1]:
        a = sliced(a, (0, 0, z), (0, 0, 1))
    for x, y, deg, _ in seams:
        a = sliced(a, (x, y, 0), (math.cos(math.radians(deg)), math.sin(math.radians(deg)), 0))
    x, y, z = a.p.reshape(-1, 3).T
    before, after, out = np.array(steps, float).T
    half, mid = np.ptp(y) / 2, (y.max() + y.min()) / 2
    way = 1 + np.interp(z, before, out) / half
    lie = sum(s * np.abs((x - sx) * math.cos(math.radians(deg)) + (y - sy) * math.sin(math.radians(deg))) for sx, sy, deg, s in seams)
    new = np.c_[x * (1 + (way - 1) * 0.35) * inner ** 0.3, mid + (y - mid) * way * inner ** 0.3, np.interp(z, before, after) * inner * np.clip(1 + lie - lie.max(), 0.3, 1)]
    under = facing(a)[:, 2] < -0.5
    b = L.Arr(new.reshape(-1, 3, 3), a.n, a.uv, a.pid)
    return b.pick(~(under & (facing(b)[:, 2] < -0.5)))


def laid(a, x, y, yaw=0, tilt=0, roll=0, top=None, low=0.0, turn=None, flat=1.0, crop=None):
    """A piece as it is, put down with its middle at x, y: turned by `turn` onto its flat side, its bumps pressed by `flat`, what stands above `crop` pressed down to it, its highest corner at `top` or its lowest at `low`. What ends up in the ground is left out."""
    a = a.at(turn or Matrix())
    z = a.p[..., 2]
    a.p[..., 2] = np.median(z) + (z - np.median(z)) * flat
    if crop:
        a.p[..., 2] = np.minimum(z, crop + np.maximum(z - crop, 0) * 0.2)
    a = a.at(R('Z', yaw) @ R('Y', tilt) @ R('X', roll))
    lo, hi = a.p.reshape(-1, 3).min(0), a.p.reshape(-1, 3).max(0)
    a.p += np.array([x - (lo[0] + hi[0]) / 2, y - (lo[1] + hi[1]) / 2, low - lo[2] if top is None else top - hi[2]])
    return a.pick(a.p[..., 2].max(1) > -0.02)


def lengthwise(a):
    """Turns a bent bar so that it lies along X in one plane."""
    p = a.p.reshape(-1, 3)
    _, _, m = np.linalg.svd(p - p.mean(0), full_matrices=False)
    if np.linalg.det(m) < 0:
        m[2] *= -1
    return Matrix(m.tolist()).to_4x4()


class Heavy:
    """The parts of a baked wreck in their own frames, and what is made of them."""

    def __init__(self, out, sheet, build, v):
        Q.low = True
        w = build()
        Q.low = False
        for p in w.parts:
            p.low = p.low or p.geo
        lows = w.lows()
        with bpy.data.libraries.load(str(Path(out) / f'{sheet}.blend')) as (_, dst):
            dst.objects = [f'v{v}_lod0']
        ob = dst.objects[0]
        bpy.context.scene.collection.objects.link(ob)
        counts = [(p, m, len(o.data.polygons)) for p, o in zip(w.parts, lows) for m in p.at]
        assert sum(n for _, _, n in counts) == len(ob.data.polygons), f'v{v}: the script no longer describes the baked model'
        ob.data.attributes.new('piece', 'INT', 'FACE').data.foreach_set('value', np.repeat(np.arange(len(counts)), [n for _, _, n in counts]).astype(np.int32))
        k.modifier(ob, 'TRIANGULATE')
        a, pid = L.plain(ob, 0), np.empty(len(ob.data.polygons), np.int32)
        ob.data.attributes['piece'].data.foreach_get('value', pid)
        self.v, self.parts, self.made = v, {}, []
        for i, (p, m, _) in enumerate(counts):
            self.parts.setdefault(p.name, []).append(a.pick(pid == i).at(m.inverted()))
        for o in [*lows, ob]:
            bpy.data.objects.remove(o)

    def fold(self, names, steps, seams, inner=1.0, angle=10, most=None, turn=None):
        a = L.cat([self.parts[n][0] for n in names.split()]).at(turn or Matrix())
        if most and len(a.p) > most:
            o = shrink(L.to_object(a, 'thin', [], np.zeros(len(a.p), int), False), most)
            a = L.plain(k.modifier(o, 'TRIANGULATE'), 0)
            bpy.data.objects.remove(o)
        self.made.append((folded(a, steps, seams, inner), angle))

    def lay(self, name, x, y, *turns, i=0, angle=30, **kw):
        self.made.append((laid(self.parts[name][i], x, y, *turns, **kw), angle))

    def heights(self, xy):
        """How high everything made so far lies there."""
        p = np.concatenate([a.p for a, _ in self.made]).reshape(-1, 3)
        tree = BVHTree.FromPolygons(p.tolist(), np.arange(len(p)).reshape(-1, 3).tolist())
        hits = [tree.ray_cast(Vector((x, y, 9)), Vector((0, 0, -1)))[0] for x, y in xy]
        return np.array([h.z if h else 0.0 for h in hits])

    def links(self, path, pitch, seed):
        """Track laid over whatever lies there: it touches the high spots and spans the gaps."""
        way = np.array([q[:] for q in curve([(x, y, 0) for x, y in path], pitch / 2)])
        near = lambda z, n: np.lib.stride_tricks.sliding_window_view(np.pad(z, n, mode='edge'), 2 * n + 1)
        way[:, 2] = near(near(self.heights(way[:, :2]), 3).max(1), 2).mean(1) + 0.03
        self.made += [(self.parts['link'][0].at(m), 30) for m in chain(way[::2].tolist(), pitch, (0, 0, 1), 3.0, seed)]

    def steps(self, kind, letter, limits):
        mat = next(m for m in bpy.data.materials if m.name == letter)
        whole, out = k.join([k.smooth(L.to_object(a, 'bit', [mat], np.zeros(len(a.p), int), False), angle) for a, angle in self.made if len(a.p)], 'whole'), []
        print('[flat]', kind, self.v, k.tris(whole), 'triangles, size', [round(q, 2) for q in whole.dimensions], 'highest', round(float(coords(whole.data)[:, 2].max()), 2))
        for i, n in enumerate(limits[:2]):
            out.append(close(k.copy(whole, f'v{self.v}x_lod{i}'), n))
        bpy.data.objects.remove(whole)
        return out + [far_step(out[0], self.v, kind, limits[2])]


def drafts(out, sheets, run, views=((38, 16), (160, 24))):
    """Pictures of the nearest flattened steps, nothing written into the game. sheets = {letter: name of the .npz}; run() = {model: steps}."""
    for letter, name in sheets.items():
        baked(out, name).name = letter
    show([o for steps in run().values() for o in steps], out, views)
