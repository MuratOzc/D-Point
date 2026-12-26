"""Front-line props that share the sheets `army` (cloth, wood, earth) and `army2` (steel, concrete).

pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --factory-startup --python art/props/military/front.py -- [kinds] [--quick] [--reuse] [--look <folder>] [--save]'
"""
import sys
import tempfile
import traceback
import types
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mil import *  # noqa: E402,F403
import camp  # noqa: E402

ARGV = k.argv()
LOOK = ARGV[ARGV.index('--look') + 1] if '--look' in ARGV else None
WANT = [a for a in ARGV if not a.startswith('-') and a != LOOK]
K = Stock(['army', 'army2'])

BL, BW, BH = 0.64, 0.36, 0.172


def bag_shape(u, v):
    """Smooth bag: u from end to end, v from the crease below the front over the top to the crease below the back."""
    t = np.abs(2 * u - 1)
    a = -0.62 + v * (math.pi + 1.24)
    thick = np.sqrt(np.maximum(0, 1 - t ** 5)) * 0.95 + 0.05
    wide = 0.8 + 0.2 * np.sqrt(np.maximum(0, 1 - t ** 4))
    c, s = np.cos(a), np.sin(a)
    y = -np.sign(c) * np.abs(c) ** 0.75 * BW / 2 * wide
    z = np.sign(s) * np.abs(s) ** 0.8 * BH / 2 * thick
    return np.stack([(u - 0.5) * BL, y, z], -1)


def fill_bag(g):
    ob = to_object(g, 'pouch')
    s = bpy.context.scene
    s.use_gravity = False
    m = ob.modifiers.new('cloth', 'CLOTH')
    c = m.settings
    c.quality, c.mass, c.tension_stiffness, c.compression_stiffness, c.shear_stiffness, c.bending_stiffness = 7, 0.25, 40, 40, 12, 0.25
    c.air_damping = 3
    c.use_pressure, c.uniform_pressure_force = True, 5.5
    s.frame_start, s.frame_end = 1, 40
    m.point_cache.frame_start, m.point_cache.frame_end = 1, 40
    for i in range(1, 41):
        s.frame_set(i)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    v = np.array([q.co[:] for q in e.data.vertices])
    s.frame_set(1)
    bpy.data.objects.remove(ob)
    return v


def sewn_bag(seed):
    """Two sheets of cloth sewn at the rim and filled in a cloth simulation. The slow part is kept in the temporary folder; delete `dp_military` after a change here."""
    keep = Path(tempfile.gettempdir()) / 'dp_military' / f'bag{seed}.npy'
    nx, ny, L, W = 46, 28, 0.70, 0.44
    x, y = np.meshgrid(np.linspace(-L / 2, L / 2, nx + 1), np.linspace(-W / 2, W / 2, ny + 1))
    rim = (np.arange((nx + 1) * (ny + 1)) % (nx + 1) % nx == 0) | (np.arange((nx + 1) * (ny + 1)) // (nx + 1) % ny == 0)
    p = np.stack([x.ravel(), y.ravel(), np.where(rim, 0, 0.004)], -1)
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    low = p * (1, 1, -1)
    g = weld(Geo(p, f) + Geo(low, [q[::-1] for q in f]))
    rng = rnd(seed)
    g.v += rng.normal(0, 0.0012, g.v.shape)
    v = np.load(keep) if keep.exists() else fill_bag(g)
    keep.parent.mkdir(exist_ok=True)
    np.save(keep, v)
    v -= (v.max(0) + v.min(0)) / 2
    v *= np.array([BL, BW, BH * 1.45]) / np.ptp(v, axis=0)
    v[:, 2] = BH / 2 * np.tanh(v[:, 2] / (BH / 2) * 1.05) / math.tanh(1.05 * 1.45)
    ob = to_object(Geo(v, g.f), f'bag{seed}', angle=180)
    k.modifier(ob, 'SUBSURF', levels=2, render_levels=2)
    w = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', w)
    w = w.reshape(-1, 3)
    n = normals(from_object(ob))
    o = w + seed * 3.1
    w += n * (0.010 * noise(o, 0.16, 1) + 0.005 * noise(o, 0.06, 2) + 0.0022 * noise(o * (1, 3, 1), 0.035, 3))[:, None]
    ob.data.vertices.foreach_set('co', w.ravel())
    ob.data.update()
    return ob


def burlap(name, color, seed, torn=False):
    n = Net(name)
    p = n.xyz()
    n.p = n.scaled(1.0, off=(seed * 3.7, seed * 1.9, seed * 0.7))
    c = n.mix(rgb(color), n.tone(rgb(color), 0.78, 1.32), n.mul(n.step(n.noise(6, 6), 0.35, 0.7), 0.7))
    c = n.mix(c, n.tone(rgb(color), 1.05, 0.6), n.mul(n.step(n.noise(11, 7, 0.62), 0.5, 0.75), 0.6))
    c = n.mix(c, rgb(0x4f4634), n.mul(n.step(n.noise(5, 5, off=(1, 8, 4)), 0.56, 0.74), 0.55))
    c = n.mix(c, n.tone(c, 1.0, 0.72), n.mul(n.step(n.noise((160, 24, 24), 3), 0.5, 0.7), 0.45))
    seam_x = n.m('ABSOLUTE', n.m('SUBTRACT', p[0], BL / 2 - 0.035))
    stitch = n.mul(n.step(seam_x, 0.005, 0.002), n.step(n.m('SINE', n.mul(p[1], 420)), -0.2, 0.2))
    c = n.mix(c, rgb(0xcfc4a4), n.mul(stitch, 0.8))
    c = n.mix(c, n.tone(c, 1.05, 0.34), n.mul(n.step(n.add(n.m('ABSOLUTE', p[0]), n.mul(n.noise(12, 4), 0.03)), BL / 2 - 0.075, BL / 2 + 0.005), 0.85))
    d = n.step(n.ao(0.05), 0.9, 0.4)
    c = n.mix(c, rgb(0x3a3022), n.mul(d, 0.75))
    h = n.add(n.mul(n.noise(150, 2), 0.3), n.add(n.mul(n.noise(45, 4), 0.8), n.mul(stitch, 0.7)))
    r = 0.93
    if torn:
        wob = n.mul(n.m('SUBTRACT', n.noise(14, 4), 0.5), 0.12)
        q = n.m('ABSOLUTE', n.add(n.add(n.mul(p[0], 0.5), n.mul(p[1], 0.8)), wob))
        reach = n.step(n.m('ABSOLUTE', n.add(p[0], 0.03)), 0.22, 0.1)
        gap = n.mul(n.step(q, 0.034, 0.026), reach)
        lip = n.mul(n.step(q, 0.06, 0.03), reach)
        grit = n.mix(rgb(0xb09468), rgb(0x8d744e), n.noise(120, 4))
        c = n.mix(n.mix(c, n.tone(c, 0.8, 1.35), n.mul(lip, 0.5)), grit, gap)
        h = n.m('SUBTRACT', n.add(h, n.mul(lip, 1.5)), n.mul(gap, 4.5))
    return n.done(c, r, 0.0, h, 0.0028)


def sand():
    n = Net('sand')
    c = n.mix(rgb(0xa88d62), rgb(0x7d6645), n.step(n.noise(7, 8, 0.65), 0.35, 0.7))
    c = n.mix(c, rgb(0x5b4b35), n.mul(n.step(n.noise(3, 5, off=(3, 1, 7)), 0.5, 0.7), 0.6))
    st = n.mul(n.step(n.cells(38), 0.32, 0.22), n.step(n.white(n.cells(38, 1)), 0.72, 0.74))
    c = n.mix(c, rgb(0x9a917f), st)
    return n.done(c, 0.96, 0.0, n.add(n.mul(n.noise(26, 9, 0.7), 1.2), n.mul(st, 0.5)), 0.014)


BAGS = 5
TONES = (0xa08a60, 0x93825f, 0xa9946a, 0x8c7d58, 0x9d875e)
fresh = '--reuse' not in ARGV
AREA = (0.68, 0.62)
for i in range(BAGS):
    torn = i == BAGS - 1
    px = (i * 256, 0, 256, 240) if not torn else (0, 240, 256, 240)
    K.region(f'bag{i}', px, AREA, burlap(f'bag{i}', TONES[i], i, torn), fn=bag_shape, detail=(28, 28), high=sewn_bag(i + 1) if fresh else None, cage=0.035)
SAND = K.region('sand', (256, 240, 256, 240), (0.72, 0.675), sand())
WALLPX = (512, 240, 160, 56)
K.region('wall', WALLPX, (3.2, 1.0), sand())


def canvas():
    """Tent cloth: panels 64 cm wide with double seams, soft folds that run down the slope, stains."""
    n = Net('canvas')
    p = n.xyz()
    base = rgb(0x9a9775)
    c = n.mix(base, n.tone(base, 0.75, 1.25), n.mul(n.step(n.noise(1.9, 6), 0.35, 0.7), 0.6))
    c = n.mix(c, n.tone(base, 1.05, 0.66), n.mul(n.step(n.noise((1.4, 1, 4.5), 7, 0.62), 0.5, 0.74), 0.65))
    c = n.mix(c, rgb(0x5d5238), n.mul(n.step(n.noise(2.7, 6, off=(4, 1, 8)), 0.6, 0.74), 0.4))
    fr = n.m('FRACT', n.m('DIVIDE', n.add(p[2], 0.32), 0.64))
    d = n.mul(n.m('ABSOLUTE', n.m('SUBTRACT', fr, 0.5)), 0.64)
    flat = n.step(d, 0.016, 0.012)
    stitch = n.mul(n.step(n.m('ABSOLUTE', n.m('SUBTRACT', d, 0.009)), 0.0028, 0.001), n.step(n.m('SINE', n.mul(p[0], 520)), -0.3, 0.1))
    c = n.mix(c, n.tone(c, 1.0, 0.8), n.mul(flat, 0.55))
    c = n.mix(c, n.tone(c, 1.0, 0.55), n.mul(n.step(n.m('ABSOLUTE', n.m('SUBTRACT', d, 0.016)), 0.005, 0.0), 0.7))
    c = n.mix(c, rgb(0xc9c3a0), n.mul(stitch, 0.55))
    fold = n.add(n.mul(n.noise((0.9, 1, 7), 3, 0.5), 1.5), n.mul(n.noise((3, 1, 5), 4, 0.5, off=(2, 0, 5)), 0.8))
    return n.done(c, 0.92, 0.0, n.add(fold, n.add(n.mul(flat, 0.12), n.mul(stitch, 0.05))), 0.03)


def boards(count, high):
    n = Net('boards')
    p = n.xyz()
    q = n.m('DIVIDE', p[2], high / count)
    idx, fr = n.m('FLOOR', q), n.m('FRACT', q)
    r = n.white(idx)
    shift = n.node('ShaderNodeCombineXYZ', i_0=n.add(p[0], n.mul(r, 3.1)), i_1=n.mul(r, 5.0), i_2=p[2])
    raw = n.tex('rough_wood', size=0.9, p=shift, turn=0)
    grain = n.noise((3, 1, 90), 6, 0.6, p=shift)
    c = n.tone(n.mix(raw, rgb(0x9c876a), 0.45), 0.85, 1.05)
    c = n.mix(c, n.tone(c, 0.9, 1.45), n.mul(n.step(r, 0.5, 1.0), 0.6))
    c = n.mix(c, n.tone(c, 1.05, 0.55), n.mul(n.step(grain, 0.48, 0.72), 0.65))
    c = n.mix(c, rgb(0x6f6b62), n.mul(n.step(n.noise(2.2, 5, p=shift), 0.45, 0.7), 0.5))
    side = n.m('ABSOLUTE', n.m('SUBTRACT', fr, 0.5))
    gap = n.step(side, 0.465, 0.49)
    c = n.mix(c, rgb(0x14100b), n.mul(gap, 0.92))
    ends = n.m('ABSOLUTE', p[0])
    nail = n.step(n.node('ShaderNodeVectorMath', 1, operation='LENGTH', i_0=n.node('ShaderNodeCombineXYZ', i_0=n.m('SUBTRACT', ends, 0.585), i_1=0.0, i_2=n.mul(n.m('SUBTRACT', side, 0.25), high / count))), 0.006, 0.0035)
    c = n.mix(c, rgb(0x33241b), nail)
    h = n.m('SUBTRACT', n.add(n.mul(grain, 0.5), n.mul(r, 0.4)), n.add(n.mul(gap, 2.5), n.mul(nail, 0.4)))
    return n.done(c, 0.88, 0.0, h, 0.006)


def garnish():
    """Camouflage net from outside: strips of burlap in three colours tied into dark string."""
    n = Net('garnish')
    c, h = rgb(0x171a10), 0.0
    for i, (a, col) in enumerate(((35, 0x434d28), (-50, 0x5c4f31), (80, 0x333e20), (10, 0x4d512b), (-20, 0x3a3821))):
        q = n.node('ShaderNodeMapping', i_0=n.p, i_1=(i * 1.7, 0, i * 0.9), i_2=(0, math.radians(a), 0))
        wob = n.node('ShaderNodeVectorMath', operation='ADD', i_0=q, i_1=n.node('ShaderNodeVectorMath', operation='SCALE', i_0=n.node('ShaderNodeTexNoise', 1, i_Vector=q, i_Scale=9.0, i_Detail=2.0), i_Scale=0.05))
        d = n.cells((3.2, 1, 14), p=wob)
        strip = n.step(d, 0.42, 0.36)
        c = n.mix(c, n.mix(rgb(col), n.tone(rgb(col), 0.8, 1.35), n.noise(23, 5, p=q)), strip)
        h = n.blend(h, n.add((i + 1) * 0.16, n.mul(n.m('SUBTRACT', 0.4, d), 0.7)), strip)
    return n.done(c, 0.94, 0.0, h, 0.03)


def dirt():
    n = Net('dirt')
    a, b = n.tex('brown_mud_02', size=1.3), n.tex('forrest_ground_01', size=1.5)
    c = n.mix(n.mix(a, b, n.step(n.noise(2.6), 0.3, 0.75)), rgb(0x4a3b29), 0.66)
    st = n.mul(n.step(n.cells(20), 0.3, 0.2), n.step(n.white(n.cells(20, 1)), 0.66, 0.68))
    c = n.mix(c, rgb(0x6e6454), n.mul(st, 0.6))
    clod = n.noise(14, 9, 0.7)
    c = n.mix(c, n.tone(c, 1.0, 0.55), n.mul(n.step(clod, 0.5, 0.32), 0.7))
    return n.done(c, 0.96, 0.0, n.add(n.mul(clod, 1.3), n.mul(st, 0.4)), 0.03)


CANVAS = K.region('canvas', (0, 480, 512, 256), (2.56, 1.28), canvas())
PLANK = K.region('plank', (512, 480, 512, 256), (1.28, 0.64), boards(5, 0.64))
GARN = K.region('garn', (512, 296, 256, 184), (0.9, 0.647), garnish())
DIRT = K.region('dirt', (768, 240, 256, 240), (0.9, 0.844), dirt())
K.rest(0, (0, 736, 1024, 288))


def rolled(name, web, seed):
    """One side of a rolled steel bar, 2.2 m long: scale, rust, the rest of red primer, bright scars. `web`: dark towards both edges."""
    n = Net(name)
    p = n.xyz()
    n.p = n.scaled(1.0, off=(seed * 5.3, 0, seed * 2.1))
    c = n.mix(n.tex('rusty_metal_02', size=0.7), rgb(0x54321f), 0.74)
    c = n.mix(c, rgb(0x33251f), n.mul(n.step(n.noise((5, 1, 9), 7, 0.65), 0.45, 0.66), 0.8))
    c = n.mix(c, rgb(0x5a2c22), n.mul(n.step(n.noise((3, 1, 5), 6, off=(3, 0, 1)), 0.55, 0.6), 0.6))
    c = n.mix(c, rgb(0x7f4a28), n.mul(n.step(n.noise(17, 7, 0.68), 0.56, 0.72), 0.5))
    side = n.m('ABSOLUTE', n.m('SUBTRACT', n.m('DIVIDE', p[2], 0.1375), 0.5))
    r, m = 0.86, 0.0
    if web:
        c = n.mix(c, rgb(0x1f1713), n.mul(n.step(side, 0.3, 0.5), 0.85))
    else:
        e = n.mul(n.step(side, 0.455, 0.49), n.step(n.noise(16, 6, 0.7), 0.42, 0.6))
        c, r, m = n.mix(c, rgb(0x8a7f75), n.mul(e, 0.7)), n.blend(r, 0.5, e), n.mul(e, 0.7)
    ends = n.mul(n.step(n.add(n.m('ABSOLUTE', p[0]), n.mul(n.noise(9, 5), 0.2)), 0.98, 1.14), 0.75)
    c = n.mix(c, rgb(0x5d4c38), ends)
    return n.done(c, r, m, n.add(n.mul(n.noise(34, 7, 0.68), 1.0), n.mul(n.noise(7, 4), 0.5)), 0.004)


TOP, BASE = 0.235, 0.53


def tooth_width(z):
    return BASE + (TOP - BASE) * np.clip(z, 0, 1)


def tooth_high():
    """Cast stop with knocked corners, as many faces as the bake wants."""
    out = []
    n = 70
    a, b = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    a, b, o = a.ravel(), b.ravel(), np.ones((n + 1) ** 2)
    f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]
    for q in (np.stack([a, -o, b], -1), np.stack([o, a, b], -1), np.stack([-a, o, b], -1), np.stack([-o, -a, b], -1), np.stack([a, b, o], -1)):
        out.append(Geo(q, f))
    g = weld(total(out))
    q = np.abs(g.v)
    e = np.sort(q, axis=1)[:, 1]
    z = (g.v[:, 2] + 1) / 2 * 1.06 - 0.06
    w = tooth_width(z)
    p = np.stack([g.v[:, 0] * w, g.v[:, 1] * w, z], -1)
    knock = smooth(0.72, 1.0, e) * np.maximum(0, fbm(p, 0.3, 4) * 1.5 + 0.02) * 0.2
    inward = np.stack([-p[:, 0], -p[:, 1], 0.45 - z], -1)
    p += unit(inward) * (knock + 0.012 * smooth(0.93, 1.0, e))[:, None]
    p += normals(Geo(p, g.f)) * (0.004 * noise(p, 0.12, 2) + 0.0018 * noise(p, 0.03, 5))[:, None]
    return to_object(Geo(p, g.f), 'tooth', angle=180)


def tooth_side(turn):
    m = np.array(R('Z', turn))[:3, :3]

    def f(u, v):
        w = tooth_width(v)
        return np.stack([(u * 2 - 1) * w, -w, v], -1) @ m.T
    return f


K.region('flange', (0, 0, 1024, 64), (2.2, 0.1375), rolled('flange', False, 1), 1)
K.region('web', (0, 64, 1024, 64), (2.2, 0.1375), rolled('web', True, 2), 1)
STOP = tooth_high() if fresh else None
for i in range(4):
    K.region(f'tooth{i}', (i * 256, 128, 256, 256), (1.06, 1.0), concrete('tooth', top=1.0, streaks=0.9, moss=0.75, chips=0.35, mud=0.9), 1, fn=tooth_side(i * 90), detail=(6, 6), high=k.copy(STOP, f'stop{i}') if fresh else None, cage=0.06)
if fresh:
    bpy.data.objects.remove(STOP)
CONC = K.region('conc', (0, 384, 256, 256), (0.72, 0.72), concrete('conc', boards=False, streaks=0, moss=0.35, chips=0, mud=0), 1)
RAW = K.region('raw', (256, 384, 256, 256), (0.72, 0.72), broken_concrete('raw'), 1)
STEEL = K.region('steel', (512, 384, 256, 256), (0.72, 0.72), paint('steel', 0x5a604a, rust=0.35, wear=0.7), 1)
RUST = K.region('rust', (768, 384, 256, 256), (0.72, 0.72), rust('rust'), 1)
K.rest(1, (0, 640, 1024, 384))


def bag(i, vs, pinch=False, ends=0.13):
    """Low bag over the strips `vs`; `pinch` closes the ends to a point, for bags seen from one side."""
    reg = K.reg[f'bag{i}']
    if not pinch:
        return grid(bag_shape, [0, ends, 1 - ends, 1], vs, reg, AREA, normal=True)
    g = grid(bag_shape, [ends, 1 - ends], vs, reg, AREA, normal=True)
    m, n = (vs[0] + vs[-1]) / 2, len(vs) - 1
    out = [g]
    for u, a in ((0.0, 0), (1.0, 1)):
        p, q = bag_shape(np.array([u]), np.array([m]))[0], np.array([(a - 0.5) * 1.2, -0.8, 0.05])
        for j in range(n):
            x, y = j * 2 + a, (j + 1) * 2 + a
            tri = [y, x] if u else [x, y]
            src = {c: k2 for k2, c in enumerate(g.f[j])}
            uv = [g.uv[j][src[c]] for c in tri] + [reg.uv(u * AREA[0], m * AREA[1])]
            nn = [g.n[j][src[c]] for c in tri] + [q]
            out.append(Geo([g.v[c] for c in tri] + [p], [(0, 1, 2)], [np.array(uv)], reg.sheet, [np.array(nn)]))
    return weld(total(out))


def bag_card(i, v0, v1):
    """One flat side of a bag."""
    reg = K.reg[f'bag{i}']
    x, v = np.array([0.0, 1.0, 1.0, 0.0]), np.array([v0, v0, v1, v1])
    p = bag_shape(np.full(4, 0.5), v)
    p[:, 0] = (x - 0.5) * BL * 0.97
    e, u = 1e-3, np.clip(x, 0.13, 0.87)
    n = unit(np.cross(bag_shape(u + e, v) - bag_shape(u - e, v), bag_shape(u, v + e) - bag_shape(u, v - e)))
    return Geo(p, [(0, 1, 2, 3)], [reg.uv(x * AREA[0], v * AREA[1])], reg.sheet, [n])


def tone(rng, lo=0.66):
    a = rng.uniform(lo, 1.0)
    return a, a * rng.uniform(0.95, 1.0), a * rng.uniform(0.86, 1.0)


STEP = 0.152


def bag_wall(courses, lod, seed, height=lambda x: 99, torn=0.06):
    """Two leaves of bags in bond, a dark core between them. `height(x)`: courses that still stand there."""
    rng = rnd(seed)
    out = []
    sag = lambda x, r: 0.05 * r / courses * float(noise(np.array([[x, 0, seed * 3.7]]), 0.8, seed)[0])
    for r in range(courses):
        lean = 0.185 - r * 0.006
        row = [(q * 0.62, s, 0) for q in range(-2, 3) for s in (-1, 1)] if r % 2 == 0 else [(q * 0.64, s, 0) for q in (-1.5, -0.5, 0.5, 1.5) for s in (-1, 1)] + [(q * 1.41, 0, 1) for q in (-1, 1)]
        for x, s, head in row:
            i, mirror, tint = int(rng.integers(0, BAGS - 1)), rng.random() < 0.5, tone(rng)
            wob, dy, dz, tip = rng.uniform(-4, 4), rng.uniform(-0.02, 0.02), rng.uniform(-0.006, 0.006) + sag(x, r), rng.uniform(-3, 3)
            if rng.random() < torn:
                i = BAGS - 1
            if r >= height(x):
                continue
            top = r + 1 >= min(courses, height(x))
            m = [T(x, s * lean + dy, BH / 2 + r * STEP + dz - 0.01), R('Z', wob), R('Y', tip)]
            if head:
                face = [R('Z', 90 if x > 0 else -90), S(-1.27 if mirror else 1.27, 1.12, 1.3 if top else 1.55)]
                if lod == 0:
                    out.append(bag(i, [0, 0.141, 0.36, 0.64, 0.86, 1], pinch=True, ends=0.07).at(*m, *face).tint(*tint))
                else:
                    out += [bag_card(i, 0.02, 0.36).at(*m, *face).tint(*tint)] + [bag_card(i, 0.02, 0.36).at(*m, R('Z', q), T(0, -0.2, 0), S(0.56, 1, 1.0)).tint(*tint) for q in (0, 180)] + ([bag_card(i, 0.36, 0.64).at(*m, *face).tint(*tint)] if top else [])
                continue
            face = [R('Z', 180 if s > 0 else 0), S(-1.08 if mirror else 1.08, 1.06, 1.12 if top else 1.62)]
            if lod == 0:
                g = bag(i, [0, 0.141, 0.36, 0.64, 0.86, 1]) if top else bag(i, [0, 0.141, 0.38], pinch=True, ends=0.07)
            else:
                g = bag_card(i, 0.02, 0.36) + bag_card(i, 0.36, 0.64) + bag_card(i, 0.64, 0.98) if top else bag_card(i, 0.02, 0.36)
            out.append(g.at(*m, *face).tint(*tint))
    return total(out)


def core(courses, x0=-1.5, x1=1.5):
    g = box((x1 - x0, 0.56, courses * STEP - 0.03), K.reg['sand'], rnd(3)).at(T((x0 + x1) / 2, 0, courses * STEP / 2 - 0.02)).tint(0.26)
    return g.pick(i for i, q in enumerate(g.f) if g.v[list(q)][:, 2].max() > 0.05)


def far_wall(steps):
    """The whole wall as five sides with the small picture of it; `steps`: (x, height) along the top."""
    reg, out = K.reg['wall'], []
    for (x0, z0), (x1, z1) in zip(steps, steps[1:]):
        uv = lambda q: reg.uv([q[i][0] + 1.6 for i in range(4)], [min(1.0, q[i][2]) for i in range(4)])
        a = [(x0, -0.37, 0), (x1, -0.37, 0), (x1, -0.33, z1), (x0, -0.33, z0)]
        b = [(x1, 0.37, 0), (x0, 0.37, 0), (x0, 0.33, z0), (x1, 0.33, z1)]
        c = [(x0, -0.33, z0), (x1, -0.33, z1), (x1, 0.33, z1), (x0, 0.33, z0)]
        out += [Geo(a, [(0, 1, 2, 3)], [uv(a)], 0), Geo(b, [(0, 1, 2, 3)], [uv(b)], 0), Geo(c, [(0, 1, 2, 3)], [reg.uv([x0 + 1.6, x1 + 1.6, x1 + 1.6, x0 + 1.6], [0.1, 0.1, 0.42, 0.42])], 0)]
    for (x, z), s in ((steps[0], -1), (steps[-1], 1)):
        p = [(x, -s * 0.37, 0), (x, s * 0.37, 0), (x, s * 0.33, z), (x, -s * 0.33, z)]
        out.append(Geo(p, [(0, 1, 2, 3)], [reg.uv([0.1, 0.84, 0.8, 0.14], [0, 0, z, z])], 0))
    return total(out).tint(0.9)


def heap(hx, hy, high, seed):
    """Height of a loose pile that runs out at hx, hy."""
    def h(x, y):
        p = np.stack([np.asarray(x, float), np.asarray(y, float), np.zeros_like(np.asarray(x, float))], -1)
        e = 1 - np.hypot(np.abs(p[..., 0] / hx) ** 1.3, np.abs(p[..., 1] / hy) ** 1.1) + 0.16 * noise(p, 0.55, seed)
        return high * smooth(0, 0.85, e) * (1 + 0.25 * noise(p, 0.8, seed + 5)) - 0.05 * (e < 0.02)
    return h


def pile(h, hx, hy, nx, ny, reg, seed=1):
    """The surface of a heap as triangles; its picture lies flat on it and mirrors at its edges."""
    def f(u, v):
        x, y = (u * 2 - 1) * hx, (v * 2 - 1) * hy
        return np.stack([x, y, h(x, y)], -1)
    g = grid(f, nx, ny, reg, (0, 0), normal=True)
    g = g.pick(i for i, q in enumerate(g.f) if (g.v[list(q)][:, 2] > -0.045).any())
    for i, q in enumerate(g.f):
        p = g.v[list(q)]
        c = np.floor(p.mean(0)[:2] / (reg.w, reg.h))
        t = p[:, :2] - c * (reg.w, reg.h)
        t = np.where(c % 2 == 1, (reg.w, reg.h) - t, t)
        g.uv[i] = reg.uv(np.clip(t[:, 0], 0, reg.w), np.clip(t[:, 1], 0, reg.h))
    return g


def strewn(n, h, hx, hy, lod, seed, torn=0.3, flat=0.6):
    """Bags thrown over a heap, lower ones first; some burst and slack."""
    rng = rnd(seed)
    out, put = [], []
    for _ in range(n * 12):
        if len(put) == n:
            break
        x, y = rng.uniform(-hx, hx), rng.uniform(-hy, hy)
        if any(math.hypot(x - a, y - b) < 0.34 for a, b in put):
            continue
        put.append((x, y))
    for x, y in sorted(put, key=lambda q: float(h(*q))):
        i, slack = int(rng.integers(0, BAGS - 1)), rng.uniform(0.75, 1.0)
        if rng.random() < torn:
            i, slack = BAGS - 1, rng.uniform(flat - 0.15, flat + 0.15)
        z, e, tint, turn = float(h(x, y)), 0.12, tone(rng, 0.7), rng.uniform(0, 360)
        gx, gy = float(h(x + e, y) - h(x - e, y)) / (2 * e), float(h(x, y + e) - h(x, y - e)) / (2 * e)
        up = Vector((-gx, -gy, 1)).normalized()
        tilt = up.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        g = bag(i, [0.07, 0.25, 0.5, 0.75, 0.93]) if lod == 0 else bag_card(i, 0.12, 0.5) + bag_card(i, 0.5, 0.88)
        out.append(g.at(T(x, y, max(z, 0) + BH * 0.36 * slack), tilt, R('Z', turn), R('X', rng.uniform(-9, 9)), S(1.0 + (1 - slack) * 0.12, 1.0 + (1 - slack) * 0.3, slack)).tint(*tint))
    return total(out)


def soften_bags(share=0.45):
    """Takes strength out of the folds: under a high sun full folds draw hard black streaks on the sides of a bag."""
    im = K.maps[0]['normal']
    a = k._pixels(im)
    n = len(a)
    for i in range(BAGS):
        r = K.reg[f'bag{i}']
        box = a[int(r.y0 * n) - 1:int(r.y1 * n) + 2, int(r.x0 * n) - 1:int(r.x1 * n) + 2]
        q = (box[..., :2] * 2 - 1) * share
        box[..., :2] = q / 2 + 0.5
        box[..., 2] = np.sqrt(np.maximum(0, 1 - (q ** 2).sum(-1))) / 2 + 0.5
    im.pixels.foreach_set(a.ravel())
    im.update()


def wall_picture():
    """Small picture of a whole wall for the far step, put together from the pictures of its bags."""
    n = K.maps[0]['color'].size[0]
    q = n / 1024
    X0, Y0, W, H = (round(a * q) for a in WALLPX)
    rng = rnd(5)
    cells = []
    for r in range(7):
        for c in range(-1, 6):
            cells.append((r, c, int(rng.integers(0, BAGS - 1)), rng.random() < 0.5, rng.uniform(0.75, 1.0)))
    for name in MAPS:
        im = K.maps[0][name]
        a = k._pixels(im)
        out = np.zeros((H, W, 3))
        for r, c, i, mirror, dark in cells:
            x0, x1 = (c * 0.64 + (0.32 if r % 2 else 0)) / 3.2 * W, ((c + 1) * 0.64 + (0.32 if r % 2 else 0)) / 3.2 * W
            y0, y1 = r / 7 * H, (r + 1) / 7 * H
            rx, ry = K.reg[f'bag{i}'].x0 * n, K.reg[f'bag{i}'].y0 * n
            rw, rh = 252 * q, 238 * q * 0.36
            for y in range(max(0, int(y0)), min(H, int(np.ceil(y1)))):
                for x in range(max(0, int(x0)), min(W, int(np.ceil(x1)))):
                    u, v = (x + 0.5 - x0) / (x1 - x0), (y + 0.5 - y0) / (y1 - y0)
                    if not (0 <= u < 1 and 0 <= v < 1):
                        continue
                    s = 1 - u if mirror else u
                    px = a[int(ry + v * rh), int(rx + s * rw), :3].copy()
                    gap = 1 - 0.65 * max(0, abs(2 * v - 1) - 0.6) / 0.4 - 0.45 * max(0, abs(2 * u - 1) - 0.85) / 0.15
                    if name == 'color':
                        px *= dark * gap
                    elif name == 'occ':
                        px *= gap
                    elif name == 'normal' and mirror:
                        px[0] = 1 - px[0]
                    out[y, x] = px
        a[n - Y0 - H:n - Y0, X0:X0 + W, :3] = out
        im.pixels.foreach_set(a.ravel())
        im.update()


def sandbags():
    kind = Kind(K, 'sandbags')
    fall = lambda x: 5 if x < -0.9 else 4 if x < -0.2 else 3 if x < 0.5 else 2 if x < 1.2 else 1

    def whole(v, lod):
        n = (5, 6)[v]
        if lod == 2:
            return far_wall([(-1.58, n * STEP), (1.58, n * STEP)])
        return bag_wall(n, lod, 11 + v) + core(n)

    def fallen(lod):
        h = lambda x, y: heap(1.5, 0.42, 0.2, 31)(np.asarray(x) - 0.3, np.asarray(y) + 0.1)
        if lod == 2:
            return far_wall([(-1.58, 5 * STEP), (-0.7, 5 * STEP), (0.3, 3 * STEP), (1.55, 0.16)])
        out = [bag_wall(5, lod, 17, fall, 0.12), core(4.8, -1.5, -0.86), core(3.6, -0.9, -0.2), core(2.7, -0.2, 0.5), core(1.8, 0.5, 1.1), pile(h, 1.5, 0.42, (8, 4)[lod], (4, 2)[lod], K.reg['sand'])]
        rng = rnd(8)
        for x, y, z, turn, tip in ((0.75, -0.3, 0.42, 35, 12), (1.25, -0.12, 0.3, -20, -14), (0.2, -0.36, 0.12, 12, 24), (1.2, 0.2, 0.24, 70, 6)):
            i = 4 if z > 0.4 else int(rng.integers(0, 4))
            g = bag(i, [0.07, 0.25, 0.5, 0.75, 0.93]) if lod == 0 else bag_card(i, 0.12, 0.5) + bag_card(i, 0.5, 0.88)
            out.append(g.at(T(x, y, z), R('Z', turn), R('X', tip), R('Y', tip / 2)).tint(*tone(rng)))
        return total(out)

    def crushed(v, lod):
        h = heap(1.85, 0.95, 0.24, 40 + v)
        g = pile(h, 1.8, 0.9, (9, 5, 4)[lod], (5, 3, 3)[lod], K.reg['sand'])
        if lod == 2:
            return g.map(lambda p: p + np.array([0, 0, 0.09]) * (p[:, 2:] > 0.05)).tint(0.95)
        return g + strewn(23, h, 1.45, 0.62, lod, 50 + v)
    for v in (0, 1):
        kind.variant(f'v{v}', lambda lod: whole(v, lod), angle=60)
        kind.variant(f'v{v}x', lambda lod: crushed(v, lod), angle=60)
    kind.variant('v2', fallen, angle=60)
    kind.variant('v2x', lambda lod: crushed(2, lod), angle=60)
    return kind, dict(end=700, mid=45, far=190)


def bar(section, stations, regs, cap):
    """Profile along X. `section`: corners (y, z) anticlockwise seen from +X, `regs`: (region, v from, v to) for each side, `cap`: corner lists of the ends."""
    n, out = len(section), []
    sec = np.array(section, float)
    xs = np.array(stations, float)
    for i in range(n):
        a, b = sec[i], sec[(i + 1) % n]
        reg, v0, v1 = regs[i]
        v = [(x, *q) for x in xs for q in (a, b)]
        t = reg.uv(np.repeat(xs - xs[0], 2), np.tile([v0, v1], len(xs)))
        f = [(j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1)[::-1] for j in range(len(xs) - 1)]
        out.append(Geo(v, f, [t[list(q)] for q in f], reg.sheet))
    for x, s in ((xs[0], -1), (xs[-1], 1)):
        for c in cap:
            c = c if s > 0 else c[::-1]
            p = [(x, *sec[j]) for j in c]
            out.append(Geo(p, [tuple(range(len(c)))], [RUST.uv(sec[c, 0] + 0.2, sec[c, 1] + 0.2)], RUST.sheet))
    return total(out)


def ibeam(L, h=0.15, b=0.135, t=0.013, w=0.01, cuts=1, plain=False):
    F, W = K.reg['flange'], K.reg['web']
    xs = np.linspace(-L / 2, L / 2, cuts + 1)
    b, h, w = b / 2, h / 2, w / 2
    if plain:
        return bar([(-b, -h), (b, -h), (b, h), (-b, h)], xs, [(F, 0, 0.1375), (W, 0, 0.1375), (F, 0, 0.1375), (W, 0, 0.1375)], [[0, 1, 2, 3]])
    s = [(-b, -h), (b, -h), (b, -h + t), (w, -h + t), (w, h - t), (b, h - t), (b, h), (-b, h), (-b, h - t), (-w, h - t), (-w, -h + t), (-b, -h + t)]
    lip, half, web = (F, 0.0, 0.014), (W, 0.005, 0.066), (W, 0.0, 0.1375)
    return bar(s, xs, [(F, 0, 0.1375), lip, half, web, half, lip, (F, 0, 0.1375), lip, half, web, half, lip], [[0, 1, 2, 3, 10, 11], [3, 4, 9, 10], [4, 5, 6, 7, 8, 9]])


def angle_iron(L, a=0.14, t=0.013, cuts=1, plain=False):
    F, W = K.reg['flange'], K.reg['web']
    xs = np.linspace(-L / 2, L / 2, cuts + 1)
    o = a * 0.3
    s = [(-o, -o), (a - o, -o), (a - o, t - o), (t - o, t - o), (t - o, a - o), (-o, a - o)]
    if plain:
        s = [(-o, -o), (a - o, -o), (-o, a - o)]
        return bar(s, xs, [(F, 0, 0.1375), (W, 0, 0.1375), (F, 0, 0.1375)], [[0, 1, 2]] if cuts == 1 else [])
    return bar(s, xs, [(F, 0, 0.1375), (F, 0, 0.014), (W, 0.006, 0.12), (W, 0.006, 0.12), (F, 0, 0.014), (F, 0, 0.1375)], [[0, 1, 2, 3], [0, 3, 4, 5]])


def triad(spin=0):
    """Three bars at right angles, each as steep as the others."""
    a, z = math.atan(math.sqrt(0.5)), 1 / math.sqrt(3)
    c = math.sqrt(2 / 3)
    return [np.array([c * math.cos(math.radians(spin + q)), c * math.sin(math.radians(spin + q)), z]) for q in (0, 120, 240)]


def hedgehog():
    kind = Kind(K, 'hedgehog')
    L = 2.13

    def bars(v, lod, bend=None):
        out = []
        ds = triad(18 + v * 40)
        for i, d in enumerate(ds):
            side = np.cross(d, ds[(i + 1) % 3])
            off = side / np.linalg.norm(side) * (0.074 if v == 0 else 0.05)
            cuts = 1 if bend is None else (4, 2, 2)[lod]
            g = (ibeam if v == 0 and not (lod == 2 and bend) else angle_iron)(L * (1, 0.97, 1.0)[i], cuts=cuts, plain=lod > (1 if bend is None else 0))
            if bend is not None:
                g = g.map(lambda p, i=i: bend(p, i))
            roll = (12, 50, -35)[i] if v == 0 else (0, 120, 60)[i]
            out.append(g.at(along(off, off + d, roll)).tint(*[(1, 0.97, 0.95), (0.88, 0.86, 0.86), (0.95, 0.95, 0.97)][i]))
        return total(out)

    def plates(v, lod):
        if lod:
            return Geo()
        out, rng = [], rnd(4 + v)
        ds = triad(18 + v * 40)
        for i, d in enumerate(ds):
            n = np.cross(d, ds[(i + 1) % 3])
            side = n / np.linalg.norm(n)
            f = Matrix(((d[0], ds[(i + 1) % 3][0], side[0], 0), (d[1], ds[(i + 1) % 3][1], side[1], 0), (d[2], ds[(i + 1) % 3][2], side[2], 0), (0, 0, 0, 1)))
            out.append(box((0.3, 0.27, 0.014), RUST, rng).at(f, T(0.02, 0.01, 0.152)))
            for a in (-0.1, 0.13):
                for b in (-0.09, 0.1):
                    out.append(lathe([(0.004, 0.021), (0.018, 0.014), (0.0181, 0.0001)], RUST, 5).at(f, T(a, b, 0.156)))
        return total(out)

    def whole(v, lod):
        return (bars(v, lod) + plates(v, lod)).at(T(0, 0, L / 2 / math.sqrt(3) - 0.02))

    def bent(v, lod):
        """Run over: feet forced apart, bars kinked, half sunk in."""
        def bend(p, i):
            k2 = (0.75, -0.5, 0.95)[i]
            x = p[:, 0]
            a = np.sign(x) * smooth(0.12, 0.75, np.abs(x)) * k2 * (1.0 if i != 1 else np.where(x > 0, 1, 0.3))
            return np.stack([x * np.cos(a * 0.55), p[:, 1] + x * np.sin(a) * 0.35, p[:, 2] + x * np.sin(a) * 0.45], -1)
        g = bars(v, lod, bend) + plates(v, lod)
        g = g.at(R('X', 14), R('Y', -10))
        lo = np.sort(g.v[:, 2])[len(g.v) // 12]
        return g.map(lambda p: np.stack([p[:, 0] * 1.05, p[:, 1] * 1.05, np.maximum((p[:, 2] - lo) * 0.44, -0.08)], -1))
    for v in (0, 1):
        kind.variant(f'v{v}', lambda lod: whole(v, lod), angle=30)
        kind.variant(f'v{v}x', lambda lod: bent(v, lod), angle=30)
    return kind, dict(end=700, mid=45, far=170, size=[[0.85, 0.7, 0.85]], topple=True)


def tooth(first, lod, seed, stump=None):
    """One stop out of its four sides; `stump(x, y)`: height at which it broke off."""
    rng = rnd(seed)
    n = (3, 2, 1)[lod] if stump is None else (4, 2, 1)[lod]
    out = []
    drop = {}

    def cut(p):
        for i, q in enumerate(p):
            key = tuple(np.round(q, 3))
            if key not in drop:
                drop[key] = rng.uniform(0, 0.05) if q[2] > 0.99 else rng.uniform(0, 0.012)
            r = math.hypot(q[0], q[1])
            p[i, :2] -= q[:2] / max(r, 1e-6) * drop[key] * (1 if q[2] > 0 else 0)
            p[i, 2] -= drop[key] * 0.6 * (q[2] > 0.99)
        return p
    for i in range(4):
        f, reg = tooth_side(i * 90), K.reg[f'tooth{(first + i) % 4}']
        if stump is None:
            g = grid(f, n, n, reg, (1.06, 1.0))
            out.append(g.map(cut) if lod < 2 else g)
        else:
            us = np.linspace(0, 1, n + 1)
            v, t = [], []
            for u in us:
                q = f(np.array([u, u]), np.array([0.0, 1.0]))
                h = float(stump(*f(np.array([u]), np.array([0.3]))[0, :2]))
                p = f(np.array([u, u]), np.array([0.0, h]))
                v += [p[0], p[1]]
                t += [reg.uv(u * 1.06, 0.0), reg.uv(u * 1.06, h)]
            fs = [(j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1) for j in range(n)]
            out.append(Geo(v, fs, [np.array(t)[list(q)] for q in fs], reg.sheet))
    w = tooth_width(1.0)
    if stump is None:
        ring = [q for q in total(out).v if q[2] > 0.9]
        m = (3, 2, 1)[lod]
        cap = grid(lambda u, v: np.stack([(u * 2 - 1) * w, (v * 2 - 1) * w, 0 * u + 1.0], -1), m, m, CONC, (0.47, 0.47), at=(0.1, 0.1))
        if lod < 2:
            cap = cap.map(lambda p: np.array([min(ring, key=lambda r: np.linalg.norm(r - q)) if max(abs(q[0]), abs(q[1])) > w - 1e-6 else q - (0, 0, 0.015) for q in p]))
        out.append(cap)
    else:
        m = (4, 2, 1)[lod]

        def top(u, v):
            x, y = (u * 2 - 1), (v * 2 - 1)
            e = np.maximum(np.abs(x), np.abs(y))
            h = np.array([float(stump(a, b)) for a, b in zip(x * 0.45, y * 0.45)])
            rim = np.array([float(stump(*(np.array([a, b]) / max(q, 1e-6) * tooth_width(0.3)))) if q > 0 else 0 for a, b, q in zip(x, y, e)])
            h = np.where(e > 0.999, rim, h)
            ww = tooth_width(h)
            return np.stack([x * ww, y * ww, h], -1)
        g = grid(top, m, m, RAW, (0.7, 0.7))
        out.append(g)
    return total(out).at(T(0, 0, -0.03))


def rebars(n, spot, length, seed, sides=4, r=0.008):
    rng = rnd(seed)
    out = []
    for i in range(n):
        o = np.array(spot(rng), float)
        l = length * rng.uniform(0.5, 1.2)
        q = np.array([rng.normal(0, 0.5), rng.normal(0, 0.5), 1.0])
        out.append(tube([o - q * 0.05, o + q * l * 0.5, o + q * l * 0.7 + rng.normal(0, 0.3, 3) * l], r, RUST, sides, cap=False))
    return total(out)


def rubble(n, spot, size, seed, reg, cuts=3):
    rng = rnd(seed)
    out = []
    for i in range(n):
        a = rng.uniform(*size)
        x, y, z = spot(rng)
        c = chunk((a * rng.uniform(1.0, 1.7), a, a * rng.uniform(0.6, 1.0)), reg if i % 3 else CONC, seed * 50 + i, cuts, 0.09)
        out.append(c.at(T(x, y, z + a * 0.25), R('Z', rng.uniform(0, 360)), R('X', rng.uniform(-35, 35))).tint(rng.uniform(0.78, 1)))
    return total(out)


def teeth():
    kind = Kind(K, 'teeth')
    X = 1.5

    def foot(lod):
        g = box((4.3, 0.62, 0.2), CONC, rnd(2), chamfer=0.03 if lod == 0 else 0)
        return Geo(g.v, g.f, g.uv, g.s).at(T(0, 0, -0.03)).tint(0.85, 0.83, 0.78)

    def whole(lod):
        out = [foot(lod)] if lod < 2 else []
        for i, (x, y, turn, first) in enumerate(((-X, 0.05, 3, 0), (0, -0.06, -4, 1), (X, 0.03, 181, 2))):
            t = tooth(first, lod, 5 + i)
            out.append(t.at(T(x, y, 0), R('Z', turn), R('X', (1.5, -2, 0)[i]), S(1, 1, (1, 0.97, 1.0)[i])).tint(*((1, 1, 1), (0.93, 0.92, 0.9), (0.97, 0.98, 1))[i]))
        return total(out)

    def broken(lod):
        out = [foot(lod)] if lod < 2 else []
        for i, x in enumerate((-X, 0, X)):
            def h(a, b, i=i):
                p = np.array([[a, b, i * 3.0]])
                return np.clip((0.2, 0.31, 0.16)[i] + 0.16 * noise(p, 0.45, 3 + i)[0] + 0.1 * noise(p, 0.17, 9)[0] + (0.12, -0.1, 0.05)[i] * a, 0.05, 0.42)
            out.append(tooth(i, lod, 5 + i, h).at(T(x, 0, 0), R('Z', (3, -4, 181)[i])))
            if lod < 2:
                out.append(rebars((4, 0)[lod], lambda r, x=x, h=h: (lambda a, b: (x + a, b, float(h(a, b)) - 0.04))(r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25)), 0.28, 60 + i))
        spots = lambda r: (r.uniform(-2.3, 2.3), r.choice([-1, 1]) * r.uniform(0.3, 0.95), 0.0)
        out.append(rubble((19, 3, 0)[lod], spots, (0.09, 0.24), 7, RAW, 2) if lod < 2 else Geo())
        big = [((0.62, 0.5, 0.42), (-0.78, -0.62, 0.16), (15, -20, 30)), ((0.5, 0.55, 0.4), (0.82, 0.6, 0.15), (-24, 12, 75)), ((0.44, 0.4, 0.36), (1.95, -0.7, 0.13), (30, 14, 10))]
        for j, (sz, at, tw) in enumerate(big[:3 if lod < 2 else 0]):
            out.append(chunk(sz, CONC, 90 + j, (4, 1)[lod], 0.04).at(T(*at), R('Z', tw[2]), R('X', tw[0]), R('Y', tw[1])))
        return total(out)
    kind.variant('v0', whole, angle=35)
    kind.variant('v0x', broken, angle=30)
    return kind, dict(end=900, mid=50, far=220)


def cloth_uv(g, at):
    """Lays the tent cloth over faces; `at(points)` gives metres down the slope and along the ridge, mirrored at the edges of the picture."""
    for i, q in enumerate(g.f):
        a = at(g.v[list(q)])
        c = np.floor(a.mean(0) / (2.56, 1.28))
        t = a - c * (2.56, 1.28)
        t = np.where(c % 2 == 1, (2.56, 1.28) - t, t)
        g.uv[i] = CANVAS.uv(np.clip(t[:, 0], 0, 2.56), np.clip(t[:, 1], 0, 1.28))
        g.s[i] = CANVAS.sheet
    return g


def rope(a, b, lod, r=0.011):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    w = unit(np.cross(d, (0, 0, 1))) * r
    up = unit(np.cross(w, d)) * r
    ps = [w * math.cos(q) + up * math.sin(q) for q in (0, TAU / 3, 2 * TAU / 3)]
    m = (a + b) / 2 - (0, 0, 0.03)
    out = []
    for i in range(3):
        p, q = ps[i], ps[(i + 1) % 3]
        t = CANVAS.uv([0.1, 0.12, 0.12, 0.1], [0.3, 0.3, 0.6, 0.6])
        out += [Geo([a + p, a + q, b + q, b + p], [(0, 1, 2, 3)], [t], CANVAS.sheet)] if lod else [Geo([a + p, a + q, m + q, m + p], [(0, 1, 2, 3)], [t], CANVAS.sheet), Geo([m + p, m + q, b + q, b + p], [(0, 1, 2, 3)], [t], CANVAS.sheet)]
    g = total(out)
    return (g.flip() if np.dot(normals(g)[0], ps[0]) < 0 else g).tint(1.0, 0.96, 0.86)


def pole(a, b, r, n=6):
    return tube([a, b], [r, r * 0.9], PLANK.crop(0, 0.005, 1.28, 0.118), n)


def tent():
    kind = Kind(K, 'tent')
    X, Y, H = 2.45, 1.95, 2.2
    TINT = ((0.5, 0.57, 0.43), (0.74, 0.68, 0.54))

    def skin(v, x, s, side):
        """Point of the roof: s = 0 ridge, 1 eave; then the wall down to 2."""
        wall = 0.52 if v == 0 else 0.0
        eave = Y - 0.12 if v == 0 else Y
        sag = 0.055 * np.cos(x / X * math.pi / 2) + 0.0
        bay = np.abs(np.sin(x / X * math.pi * 1.5 + math.pi / 2))
        roof = np.clip(s, 0, 1)
        dip = 0.06 * np.sin(roof * math.pi) * (0.55 + 0.45 * np.sin(x * 2.7 + side)) + 0.035 * roof * (1 - bay)
        y = eave * roof
        z = H - sag - (H - wall - sag * (1 - roof)) * roof - dip
        w = np.clip(s - 1, 0, 1)
        y = y + w * (0.1 + 0.05 * np.sin(x * 4.1 + side)) + 0.05 * roof * (bay - 0.5) * (1 - w)
        z = z * (1 - w) + (-0.04) * w
        return np.stack([x, side * y, z], -1)

    def whole(v, lod):
        nx = (8, 4, 1)[lod]
        rows = [0, 0.3, 0.65, 1.0] if lod == 0 else [0, 0.5, 1.0] if lod == 1 else [0, 1.0]
        rows = rows + ([1.5, 2.0] if lod == 0 else [2.0]) if v == 0 else rows
        slope = math.hypot(Y, H)
        out = []
        for side in (-1, 1):
            f = lambda a, b: skin(v, side * -X * (2 * a - 1), np.interp(b, np.linspace(0, 1, len(rows)), rows), side)
            g = grid(f, nx, len(rows) - 1, CANVAS, (0, 0), normal=False)
            flat = np.stack([np.repeat([0], len(g.v))], -1)
            lens = np.array([min(r, 1) * slope + max(0, r - 1) * 0.55 for r in rows])
            idx = np.repeat(np.arange(len(rows)), nx + 1)
            down = {tuple(np.round(p, 6)): lens[i] for p, i in zip(g.v, idx)}
            g = cloth_uv(g, lambda p: np.stack([[down[tuple(np.round(q, 6))] for q in p], p[:, 0] + 2.56 + (side + 1) * 0.3], -1))
            out.append(g if side < 0 else g)
        roof = total(out)
        up = normals(roof)
        ok = np.mean(up[:, 2]) > 0
        roof = roof if ok else roof.flip()
        out = [weld(roof)]
        eave, wall = (Y - 0.12, 0.52) if v == 0 else (Y, 0.0)
        foot = Y - 0.02 if v == 0 else Y
        flat = lambda g: cloth_uv(g, lambda p: np.stack([2.4 - p[:, 2], p[:, 1] + 2.56], -1))
        for e in (-1, 1):
            x = e * (X - 0.02)
            top, lo, hi = (x, 0, H - 0.03), wall - 0.02, H - 0.03
            if e < 0 or lod == 2:
                p = [(x, -foot, 0), (x, -eave, max(lo, 0.0)), top, (x, eave, max(lo, 0.0)), (x, foot, 0)]
                g = Geo([(x - 0.05 * (a[2] > 0.3) * (a[2] < 1.5), a[1], a[2]) for a in p] + [(x + 0.06, 0, 0)], [(5, 0, 1, 2), (5, 2, 3, 4)] if v == 0 else [(5, 0, 2), (5, 2, 4)])
                out.append(flat(g) if e < 0 else flat(Geo(g.v, [q[::-1] for q in g.f])).tint(0.45))
                continue
            for side in (-1, 1):
                gap, roll = 0.62, 0.2
                a = [(x, side * foot, 0), (x, side * eave, max(lo, 0.0)), top, (x + 0.05, side * 0.3, 1.2), (x + 0.08, side * gap, 0.62), (x + 0.02, side * (gap + 0.1), 0.0)]
                f = [(0, 1, 5), (1, 4, 5), (1, 3, 4), (1, 2, 3)] if v == 0 else [(0, 4, 5), (0, 3, 4), (0, 2, 3)]
                g = flat(Geo(a, f if side > 0 else [q[::-1] for q in f]))
                g = g if normals(g)[0][0] > 0 else g.flip()
                out.append(g)
                if lod == 0:
                    out.append(tube([(x + 0.03, side * 0.05, H - 0.2), (x + 0.07, side * 0.34, 1.2), (x + 0.1, side * (gap + 0.02), 0.62), (x + 0.05, side * (gap + 0.16), 0.02)], [0.03, 0.06, 0.05, 0.075], CANVAS.crop(0, 0.35, 2.5, 0.28), 5, cap=False).tint(0.92))
        skin_all = total(out).tint(*TINT[v]).split()
        inside = skin_all.flip().tint(0.4) if lod < 2 else Geo()
        inside.v = inside.v - 0.03 * normals(skin_all) if len(inside.v) else inside.v
        out = [skin_all, inside]
        if lod < 2:
            for e in (-1, 1):
                out.append(pole((e * (X + 0.02), 0, -0.1), (e * (X + 0.02), 0, H + 0.16), 0.035, (6, 3)[lod]))
            for e in (-1, 1):
                out.append(rope((e * (X + 0.02), 0, H + 0.02), (e * (X + 0.75), -0.25, 0.02), lod))
                for side in (-1, 1):
                    xs = ((e * X * 0.97), e * X / 3) if lod == 0 else ((e * X * 0.97),)
                    for x in xs:
                        p = skin(v, np.array([x]), np.array([1.0 if v == 0 else 0.62]), side)[0]
                        out.append(rope(p, (x + e * 0.12, side * (Y + 0.55 if v == 0 else Y + 0.35), 0.02), lod))
                        if lod == 0:
                            out.append(tube([(x + e * 0.12, side * (Y + (0.55 if v == 0 else 0.35)), -0.05), (x + e * 0.13, side * (Y + (0.6 if v == 0 else 0.4)), 0.13)], 0.017, PLANK.crop(0, 0.005, 0.3, 0.1), 3))
        return total(out)

    def fallen(v, lod):
        """Ridge pole gone, the cloth lies in folds over what was inside."""
        nx, ny = (13, 6, 4)[lod], (11, 6, 3)[lod]

        def f(a, b):
            x, y = (a * 2 - 1) * (X + 0.25), (b * 2 - 1) * (Y + 0.1)
            p = np.stack([x, y, 0 * x + v * 9], -1)
            wob = np.stack([noise(p, 0.9, 3), noise(p, 0.9, 4)], -1) * 0.16
            e = np.minimum(1.12 - np.abs(x) / (X + 0.25), 1.12 - np.abs(y) / (Y + 0.1))
            ridge = np.abs(noise(p * (1, 1.6, 1), 0.75, 12))
            z = smooth(0, 0.55, e) * (0.12 + 0.34 * (1 - ridge) ** 2 * (0.5 + 0.5 * noise(p, 1.7, 6) + 0.4)) + 0.55 * np.exp(-((x - 1.0) ** 2 * 3 + (y + 0.2) ** 2 * 3.5))
            return np.stack([x + wob[:, 0], y + wob[:, 1], np.where(e < 0.13, -0.03, z)], -1)
        g = cloth_uv(grid(f, nx, ny, CANVAS, (0, 0)), lambda p: p[:, [1, 0]] + (2.56, 2.56)).tint(*TINT[v])
        out = [g]
        if lod < 2:
            out.append(pole((-2.0, 0.7, 0.08), (1.2, -0.5, 0.42), 0.035, (6, 3)[lod]))
            out.append(pole((1.0, -0.2, 0.2), (1.12, -0.32, 0.86), 0.033, (6, 3)[lod]))
            for a, b in (((-2.5, -1.9), (-3.0, -2.2)), ((2.4, 1.9), (2.7, 2.4)), ((2.5, -1.6), (3.1, -1.9))):
                out.append(rope((*a, 0.06), (*b, 0.02), lod))
        return total(out)
    for v in (0, 1):
        kind.variant(f'v{v}', lambda lod: whole(v, lod), angle=50, floor=0.55)
        kind.variant(f'v{v}x', lambda lod: fallen(v, lod), angle=70, floor=0.5)
    return kind, dict(end=1000, mid=55, far=240)


camp.register(types.SimpleNamespace(**globals()))
ALL = dict(sandbags=sandbags, hedgehog=hedgehog, teeth=teeth, tent=tent, **camp.KINDS)
say('surfaces ready')
K.bake()
soften_bags()
wall_picture()
if LOOK:
    for name, maps in zip(K.names, K.maps):
        for q in ('color', 'normal'):
            maps[q].filepath_raw, maps[q].file_format = f'{LOOK}/_{name}_{q}.png', 'PNG'
            maps[q].save()
bad = []
for name in WANT or ALL:
    try:
        kind, row = ALL[name]()
        if LOOK:
            kind.look(LOOK, turns=(28,), lods=(0, 1, 2) if '--steps' in ARGV else (0,))
        if '--save' in ARGV:
            kind.save(**row)
    except Exception:
        traceback.print_exc()
        bad.append(name)
if '--save' in ARGV:
    K.save()
say('done')
if bad:
    raise SystemExit(f'failed: {bad}')
