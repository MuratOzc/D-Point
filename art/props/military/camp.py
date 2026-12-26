"""The camp behind the front line: stores, kitchen, radio, gun nest, wire, trench, net, sign. Drawn on the sheets of front.py."""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mil import *  # noqa: E402,F403

F = None


def lettering(name, size, lines):
    """White letters on black, as a picture for `Net.decal`. `lines`: (text, height, x, y) in pixels, x and y of the middle."""
    path = Path(tempfile.gettempdir()) / f'dp_letters_{name}.png'
    k._run('python', '-c', "import sys,json;from PIL import Image,ImageDraw,ImageFont;s,l=json.loads(sys.argv[2]);m=Image.new('L',s);d=ImageDraw.Draw(m);[d.text((x,y),t,fill=255,anchor='mm',font=ImageFont.truetype('bahnschrift.ttf',h)) if t[0]!='>' else d.polygon([(x-h*2,y-h//4),(x+h,y-h//4),(x+h,y-h*3//4),(x+h*2,y),(x+h,y+h*3//4),(x+h,y+h//4),(x-h*2,y+h//4)],fill=255) for t,h,x,y in l];m.save(sys.argv[1])", path, json.dumps([size, lines]))
    return path


def crate_paint(letters):
    """Ammunition box: olive paint on pine, scuffed to the wood, stencilled."""
    n = Net('crate')
    p = n.xyz()
    raw = n.tone(n.mix(n.tex('rough_wood', size=0.8), rgb(0xa08a68), 0.4), 0.85, 1.0)
    c = n.mix(rgb(0x565b3c), n.tone(rgb(0x565b3c), 0.8, 1.35), n.mul(n.noise(4, 6), 0.9))
    c = n.mix(c, n.mix(c, raw, 1.0, 'MULTIPLY'), 0.45)
    up = n.xyz(n.geo.outputs['Normal'])
    front = n.step(n.m('ABSOLUTE', up[1]), 0.8, 0.9)
    text = n.mul(n.decal(letters, p[0], p[2], 0.62, 0.2, 0.0, 0.14, n.m('SIGN', n.mul(up[1], -1.0))), front, n.step(n.noise(38, 5), 0.3, 0.45))
    c = n.mix(c, rgb(0xd8d2b6), n.mul(text, 0.8))
    worn = n.m('MAXIMUM', n.step(n.noise((7, 7, 7), 8, 0.7), 0.6, 0.67), n.mul(n.edge(0.012), n.step(n.noise(15, 5), 0.36, 0.52)))
    c = n.mix(c, raw, worn)
    seam = n.step(n.m('ABSOLUTE', n.m('SUBTRACT', p[2], 0.215)), 0.004, 0.0015)
    c = n.mix(c, rgb(0x14130d), n.mul(seam, 0.9))
    c, r = soiled(n, c, n.blend(0.7, 0.88, worn), 0.7, 0.5, 0.12, 0.08)
    return n.done(c, r, 0.0, n.m('SUBTRACT', n.add(n.mul(n.noise((4, 40, 40), 5), 0.5), n.mul(n.inv(worn), 0.3)), n.mul(seam, 2.0)), 0.004, 0.005)


def sign_paint(letters):
    n = Net('sign')
    p = n.xyz()
    raw = n.tone(n.mix(n.tex('rough_wood', size=0.8), rgb(0xa08a68), 0.4), 0.8, 0.95)
    c = n.mix(rgb(0xd9d4c4), rgb(0xb8ae96), n.noise((3, 3, 20), 6))
    up = n.xyz(n.geo.outputs['Normal'])
    text = n.mul(n.decal(letters, p[0], p[2], 1.02, 0.56, 0.0, 0.0, n.m('SIGN', n.mul(up[1], -1.0))), n.step(n.m('ABSOLUTE', up[1]), 0.8, 0.9))
    c = n.mix(c, rgb(0x8c1f1a), n.mul(text, 0.92))
    bare = n.m('MAXIMUM', n.step(n.noise((5, 5, 14), 8, 0.7), 0.61, 0.66), n.mul(n.edge(0.012), n.step(n.noise(14, 5), 0.36, 0.52)))
    c = n.mix(c, raw, bare)
    seam = n.step(n.m('ABSOLUTE', n.m('SUBTRACT', n.m('FRACT', n.add(n.m('DIVIDE', p[2], 0.187), 0.5)), 0.5)), 0.485, 0.495)
    c = n.mix(c, rgb(0x15120d), n.mul(seam, 0.9))
    run = n.mul(n.step(n.noise((22, 22, 1.2), 4), 0.55, 0.75), 0.4)
    c = n.mix(c, rgb(0x5d4a34), run)
    return n.done(c, 0.8, 0.0, n.m('SUBTRACT', n.mul(n.noise((4, 4, 60), 5), 0.4), n.mul(seam, 1.6)), 0.004, 0.004)


def can_paint(name, color, press):
    """Pressed sheet steel: `press(n, x, y, z)` gives its ribs, 0..1."""
    n = Net(name)
    p = n.xyz()
    h0 = press(n, *p)
    c = n.mix(rgb(color), n.tone(rgb(color), 0.75, 1.4), n.mul(n.step(n.noise(3, 5), 0.35, 0.7), 0.5))
    c = n.mix(c, 0.0, n.mul(n.step(n.noise(46, 3), 0.5, 0.75), 0.2))
    rusty = n.mix(rgb(0x6b3a20), rgb(0x35201a), n.noise(26, 4))
    chip = n.m('MAXIMUM', n.step(n.noise(9, 9, 0.7), 0.63, 0.68), n.mul(n.m('MAXIMUM', n.edge(0.012), n.mul(n.step(h0, 0.7, 1.0), 0.8)), n.step(n.noise(21, 6, 0.7), 0.47, 0.58)))
    c = n.mix(c, rusty, chip)
    run = n.mul(n.step(n.noise((30, 30, 2.0), 4), 0.6, 0.78), 0.45)
    c = n.mix(c, rgb(0x54331f), run)
    c, r = soiled(n, c, n.blend(0.55, 0.9, chip), 0.75, 0.55, 0.16, 0.08)
    return n.done(c, r, n.mul(chip, 0.25), n.add(n.mul(h0, 1.0), n.mul(n.noise(12, 4), 0.12)), 0.011, 0.004)


def drum_ribs(n, x, y, z):
    out = 0.0
    for a, w, q in ((0.02, 0.012, 0.8), (0.3, 0.02, 1.0), (0.585, 0.02, 1.0), (0.865, 0.012, 0.8)):
        out = n.m('MAXIMUM', out, n.mul(n.step(n.m('ABSOLUTE', n.m('SUBTRACT', z, a)), w, w * 0.3), q))
    return out


def can_ribs(n, x, y, z):
    zz = n.m('SUBTRACT', z, 0.2)
    inside = n.mul(n.step(n.m('ABSOLUTE', x), 0.145, 0.135), n.step(n.m('ABSOLUTE', zz), 0.165, 0.155))
    cross = n.m('MINIMUM', n.m('ABSOLUTE', n.m('SUBTRACT', zz, n.mul(x, 1.15))), n.m('ABSOLUTE', n.add(zz, n.mul(x, 1.15))))
    rim = n.m('MAXIMUM', n.step(n.m('ABSOLUTE', x), 0.115, 0.13), n.step(n.m('ABSOLUTE', zz), 0.135, 0.15))
    seam = n.step(n.m('ABSOLUTE', y), 0.006, 0.002)
    return n.m('MAXIMUM', n.mul(inside, n.m('MAXIMUM', n.step(cross, 0.022, 0.012), rim)), seam)


def brass(name, tip):
    """Shell: brass case below `tip`, painted shot above it."""
    n = Net(name)
    p = n.xyz()
    c = n.mix(rgb(0xb08d45), rgb(0x7a5c2b), n.step(n.noise(9, 7, 0.6), 0.35, 0.7))
    c = n.mix(c, rgb(0x3b2f1c), n.mul(n.step(n.noise((26, 26, 5), 5), 0.55, 0.75), 0.6))
    top = n.step(p[2], tip - 0.002, tip + 0.002)
    shot = n.mix(rgb(0x4a4f39), rgb(0xa8842a), n.mul(n.step(p[2], tip + 0.052, tip + 0.054), n.step(p[2], tip + 0.078, tip + 0.076)))
    nose = n.step(p[2], tip + 0.2, tip + 0.204)
    shot = n.mix(shot, rgb(0x9a8a5e), nose)
    c = n.mix(c, shot, top)
    band = n.mul(n.step(p[2], tip + 0.012, tip + 0.014), n.step(p[2], tip + 0.028, tip + 0.026))
    c = n.mix(c, rgb(0x9b5b35), band)
    c = n.mix(c, n.tone(c, 0.9, 0.6), n.mul(n.step(n.noise(20, 6), 0.5, 0.7), 0.5))
    return n.done(c, n.blend(n.blend(0.32, 0.5, n.noise(14)), 0.6, n.mul(top, n.inv(nose))), n.blend(0.8, 0.05, n.mul(top, n.inv(nose))), n.noise(60, 3), 0.0004, 0.003)


def radio_face():
    n = Net('radio')
    p = n.xyz()
    up = n.xyz(n.geo.outputs['Normal'])
    c = n.mix(rgb(0x4d5440), n.tone(rgb(0x4d5440), 0.8, 1.35), n.mul(n.noise(5, 5), 0.6))
    h = 0.5
    front = n.step(n.mul(up[1], -1.0), 0.85, 0.95)
    c = n.mix(c, rgb(0x1f211c), n.mul(front, n.step(n.m('ABSOLUTE', p[0]), 0.215, 0.212), n.step(n.m('ABSOLUTE', n.m('SUBTRACT', p[2], 0.16)), 0.137, 0.134)))
    for x, z, r, col in ((-0.13, 0.22, 0.05, 0xc9c2a4), (0.02, 0.22, 0.05, 0xc9c2a4), (0.14, 0.22, 0.032, 0x0f100e), (-0.15, 0.09, 0.026, 0x0f100e), (-0.075, 0.09, 0.018, 0x0f100e), (0.0, 0.09, 0.026, 0x0f100e), (0.08, 0.09, 0.018, 0x0f100e), (0.15, 0.09, 0.03, 0x0f100e)):
        d = n.node('ShaderNodeVectorMath', 1, operation='LENGTH', i_0=n.node('ShaderNodeCombineXYZ', i_0=n.m('SUBTRACT', p[0], x), i_1=0.0, i_2=n.m('SUBTRACT', p[2], z)))
        disc = n.mul(front, n.step(d, r, r - 0.002))
        ring = n.mul(front, n.step(n.m('ABSOLUTE', n.m('SUBTRACT', d, r)), 0.005, 0.003))
        c = n.mix(n.mix(c, rgb(col), disc), rgb(0x8a8a80), ring)
        h = n.add(h, n.mul(ring, 0.5))
        if col != 0x0f100e:
            c = n.mix(c, rgb(0x2a1a14), n.mul(front, n.step(n.m('ABSOLUTE', n.m('SUBTRACT', n.m('SUBTRACT', p[0], x), n.mul(n.m('SUBTRACT', p[2], z), 0.6))), 0.003, 0.001), n.step(d, 0.04, 0.036)))
        else:
            h = n.add(h, n.mul(disc, 1.2))
    e = n.mul(n.edge(0.006), n.step(n.noise(24, 6), 0.42, 0.56))
    c = n.mix(c, rgb(0x8a857a), e)
    c, r = soiled(n, c, 0.55, 0.6, 0, 0.2, 0.05)
    return n.done(c, r, n.mul(e, 0.6), h, 0.006, 0.003)


def drum_low(n=12):
    s = F.STEEL
    g = lathe([(0.0, 0.29), (0.88, 0.29)], s, n)
    for z, up in ((0.012, -1), (0.868, 1)):
        ring = [(0.29 * math.cos(q / n * TAU), 0.29 * math.sin(q / n * TAU), z) for q in range(n)]
        g = g + Geo(ring, [tuple(range(n)) if up > 0 else tuple(range(n))[::-1]], None, s.sheet)
    return weld(g)


def can_low():
    s = F.STEEL
    g = box((0.33, 0.155, 0.41), s, rnd(1), chamfer=0.022).at(T(0, 0, 0.205))
    g += box((0.075, 0.05, 0.05), s).at(T(-0.12, 0, 0.43), R('Y', -20))
    for y in (-0.045, 0, 0.045):
        g += box((0.17, 0.018, 0.018), s).at(T(0.05, y, 0.458))
    g += box((0.02, 0.11, 0.045), s).at(T(-0.03, 0, 0.432)) + box((0.02, 0.11, 0.045), s).at(T(0.125, 0, 0.432))
    return g


def plain_box(g, size, at):
    """Six sides that take their places in the picture from the nearest faces of the detailed shape."""
    lo, hi = np.array(at) - np.array(size) / 2, np.array(at) + np.array(size) / 2
    out, nn = [], []
    mids = np.array([g.v[list(q)].mean(0) for q in g.f])
    areas = []
    for q in g.f:
        p = g.v[list(q)]
        c = np.zeros(3)
        for i in range(1, len(q) - 1):
            c = c + np.cross(p[i] - p[0], p[i + 1] - p[0])
        areas.append(c / 2)
    areas = np.array(areas)
    for ax in range(3):
        for s in (1, -1):
            n = np.zeros(3)
            n[ax] = s
            i = int(np.argmax(areas @ n))
            f = g.f[i]
            p, t = g.v[list(f)], g.uv[i]
            a, b = [q for q in range(3) if q != ax]
            A = np.stack([p[:, a], p[:, b], np.ones(len(p))], -1)
            M, *_ = np.linalg.lstsq(A, t, rcond=None)
            rect = [(lo[a], lo[b]), (hi[a], lo[b]), (hi[a], hi[b]), (lo[a], hi[b])]
            v = np.zeros((4, 3))
            v[:, [a, b]] = rect
            v[:, ax] = hi[ax] if s > 0 else lo[ax]
            w = np.cross(v[1] - v[0], v[2] - v[0])
            uv = np.array([[x, y, 1] for x, y in rect]) @ M
            lim = (t.min(0), t.max(0))
            uv = np.clip(uv, *lim)
            q = (0, 1, 2, 3)
            if w[ax] * s < 0:
                v, uv = v[::-1], uv[::-1]
            out.append(Geo(v, [q], [uv], g.s[i]))
    return total(out)


def crate_low():
    s = F.PLANK
    g = box((0.86, 0.32, 0.27), s, rnd(2)).at(T(0, 0, 0.15))
    for x in (-0.445, 0.445):
        g += box((0.03, 0.36, 0.09), s).at(T(x, 0, 0.17))
    for x in (-0.3, 0.3):
        g += box((0.09, 0.32, 0.03), s).at(T(x, 0, 0.0))
    return g


def shell_low(n=6):
    return lathe([(0, 0.0001), (0, 0.047), (0.36, 0.041), (0.51, 0.037), (0.62, 0.006)], F.STEEL, n)


def rounded(g, foot=True):
    """A shell lit as if it were round; `foot=False` leaves out the base."""
    n, keep = [], []
    for i, q in enumerate(g.f):
        p = g.v[list(q)]
        if np.ptp(p[:, 2]) < 0.02 and p[:, 2].max() < 0.05:
            n.append(None)
            keep += [i] if foot else []
            continue
        a = np.where(np.hypot(p[:, 0], p[:, 1])[:, None] > 0.004, p, p.mean(0))
        n.append(unit(np.stack([a[:, 0], a[:, 1], np.hypot(a[:, 0], a[:, 1]) * np.where(p[:, 2] > 0.5, 0.35, 0.04)], -1)))
        keep.append(i)
    return Geo(g.v, g.f, g.uv, g.s, n, g.c).pick(keep)


def wheel_low(n=14):
    r = 0.36
    return lathe([(-0.045, 0.0001), (-0.03, 0.07), (-0.005, 0.12), (0.01, r - 0.1), (-0.04, r - 0.07), (-0.055, r - 0.02), (-0.045, r), (0.045, r), (0.055, r - 0.02), (0.04, r - 0.07), (0.02, 0.1), (0.05, 0.06), (0.05, 0.0001)], F.STEEL, n)


def stove_low():
    s = F.STEEL
    g = box((1.25, 0.66, 0.5), s, rnd(3), chamfer=0.03).at(T(0, 0, 0.8))
    g += box((1.32, 0.72, 0.04), s, rnd(4)).at(T(0, 0, 1.06))
    for x in (-0.36, 0.26):
        g += lathe([(1.08, 0.255), (1.13, 0.255), (1.14, 0.24), (1.19, 0.17), (1.205, 0.0001)], s, 12).at(T(x, 0, 0))
        g += box((0.14, 0.025, 0.03), s).at(T(x, 0, 1.225))
    for x in (-0.34, 0.26):
        g += box((0.36, 0.025, 0.24), s, chamfer=0.008).at(T(x, -0.34, 0.76))
        g += box((0.1, 0.025, 0.025), s).at(T(x + 0.08, -0.36, 0.78))
    g += lathe([(1.08, 0.075), (1.9, 0.07)], s, 8).at(T(0.53, 0.2, 0))
    g += lathe([(1.86, 0.075), (1.88, 0.13), (1.98, 0.02), (1.981, 0.0001)], s, 8).at(T(0.53, 0.2, 0))
    g += box((1.5, 0.07, 0.07), s).at(T(0, -0.27, 0.51)) + box((1.5, 0.07, 0.07), s).at(T(0, 0.27, 0.51))
    return g


def mg_low():
    s = F.STEEL
    g = box((0.36, 0.055, 0.11), s, rnd(5), chamfer=0.008).at(T(0.05, 0, 0))
    g += tube([(-0.13, 0, 0.012), (-0.62, 0, 0.012)], 0.031, s, 7)
    g += tube([(-0.6, 0, 0.012), (-0.76, 0, 0.012)], [0.014, 0.018], s, 5)
    g += box((0.05, 0.03, 0.11), s).at(T(0.19, 0, -0.08), R('Y', 14))
    g += box((0.03, 0.13, 0.03), s).at(T(0.245, 0, 0.02))
    g += box((0.03, 0.014, 0.05), s).at(T(-0.1, 0, 0.075)) + box((0.02, 0.05, 0.04), s).at(T(0.12, 0, 0.07))
    return g


def radio_low():
    s = F.STEEL
    g = box((0.46, 0.27, 0.32), s, rnd(6), chamfer=0.01).at(T(0, 0, 0.16))
    g += box((0.1, 0.02, 0.02), s).at(T(0, -0.02, 0.335))
    for x, z, r in ((0.14, 0.22, 0.03), (-0.15, 0.09, 0.024), (0.0, 0.09, 0.024), (0.15, 0.09, 0.028)):
        g += lathe([(0, r), (0.022, r * 0.8), (0.0221, 0.0001)], s, 6).at(T(x, -0.135, z), R('X', 90))
    return g


def register(front):
    """Places of all single shapes on the two sheets."""
    global F
    F = front
    K = F.K
    fresh = F.fresh
    a = lettering('crate', (620, 200), [('75 MM  4 RDS', 84, 310, 62), ('LOT 44-1217', 56, 310, 148)]) if fresh else None
    b = lettering('sign', (1020, 560), [('FIELD', 150, 510, 110), ('HOSPITAL', 150, 510, 265), ('>', 74, 510, 440)]) if fresh else None
    K.part('crate', crate_low(), crate_paint(a), 0, density=1.25, steps=(lambda g: plain_box(g, (0.88, 0.33, 0.29), (0, 0, 0.143)),) * 2)
    K.part('sign', box((1.02, 0.035, 0.56), F.PLANK, rnd(1)), sign_paint(b), 0, steps=(1, 1))
    K.part('drum', drum_low(), can_paint('drum', 0x565c44, drum_ribs), 1, density=0.75, steps=(0.55, 0.3), seams=50)
    K.part('can', can_low(), can_paint('can', 0x4e553c, can_ribs), 1, density=1.35, steps=(lambda g: plain_box(g, (0.33, 0.155, 0.44), (0, 0, 0.22)),) * 2)
    K.part('shell', shell_low(), brass('shell', 0.38), 1, density=1.7, steps=(0.4, 0.2), seams=60)
    K.part('wheel', wheel_low(), can_paint('wheel', 0x4b4f3d, lambda n, x, y, z: n.step(n.node('ShaderNodeVectorMath', 1, operation='LENGTH', i_0=n.node('ShaderNodeCombineXYZ', i_0=x, i_1=y)), 0.285, 0.3)), 1, density=0.6, steps=(0.4, 0.15), seams=50)
    K.part('stove', stove_low(), paint('stove', 0x4c5040, rust=0.42, wear=0.9, dirt=0.8, bevel=0.006), 1, density=0.5, steps=(0.4, 0.12))
    K.part('mg', mg_low(), gunmetal('mg'), 1, density=1.6, steps=(0.4, 0.15))
    K.part('radio', radio_low(), radio_face(), 1, density=1.5, steps=(lambda g: plain_box(g, (0.46, 0.27, 0.32), (0, 0, 0.16)),) * 2)


def post(a, b, w, reg=None, tint=1.0):
    """Square timber from a to b, without the end that stands in the ground."""
    a, b = np.array(a, float), np.array(b, float)
    L = float(np.linalg.norm(b - a))
    reg = reg or F.PLANK
    row = 0.128
    out = []
    m = along(a, b)
    h = w / 2
    for i in range(4):
        q = [R('X', i * 90)]
        v0 = 0.004 + row * (i % 5)
        l = min(L, 1.28)
        t = reg.uv([0, l, l, 0], [v0, v0, v0 + min(w, 0.115), v0 + min(w, 0.115)])
        out.append(Geo([(0, -h, h), (L, -h, h), (L, h, h), (0, h, h)], [(0, 1, 2, 3)], [t], reg.sheet).at(m, *q))
    t = reg.uv([0.02, 0.06, 0.06, 0.02], [0.02, 0.02, 0.06, 0.06])
    out.append(Geo([(L, -h, -h), (L, h, -h), (L, h, h), (L, -h, h)], [(0, 1, 2, 3)], [t], reg.sheet).at(m).tint(0.75))
    return total(out).tint(tint)


def plank(L, w, t, seed, tint=1.0, sides=True):
    """One board along X, lying, its top at z = 0."""
    rng = rnd(seed)
    row, at = int(rng.integers(0, 5)), rng.uniform(0, max(0.001, 1.28 - L)) if L < 1.28 else 0
    P, l = F.PLANK, min(L, 1.28)
    v0, v1 = row * 0.128 + 0.005, row * 0.128 + 0.123
    x, y = L / 2, w / 2
    top = P.uv([at, at + l, at + l, at], [v0, v0, v1, v1])
    out = [Geo([(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)], [top], P.sheet)]
    if sides:
        e = P.uv([at, at + l, at + l, at], [v0, v0, v0 + 0.02, v0 + 0.02])
        c = P.uv([at, at + 0.02, at + 0.02, at], [v0, v0, v1, v1])
        out += [Geo([(-x, -y, -t), (x, -y, -t), (x, -y, 0), (-x, -y, 0)], [(0, 1, 2, 3)], [e], P.sheet).tint(0.8), Geo([(x, y, -t), (-x, y, -t), (-x, y, 0), (x, y, 0)], [(0, 1, 2, 3)], [e], P.sheet).tint(0.8)]
        out += [Geo([(x, -y, -t), (x, y, -t), (x, y, 0), (x, -y, 0)], [(0, 1, 2, 3)], [c], P.sheet).tint(0.7), Geo([(-x, y, -t), (-x, -y, -t), (-x, -y, 0), (-x, y, 0)], [(0, 1, 2, 3)], [c], P.sheet).tint(0.7)]
        out.append(Geo([(-x, y, -t), (x, y, -t), (x, -y, -t), (-x, -y, -t)], [(0, 1, 2, 3)], [top], P.sheet).tint(0.6))
    return total(out).tint(tint)


def wall_of_boards(p0, p1, high, z0=0.0, tint=1.0, back=False):
    """Boards on edge between two points, seen from the side to the right of p0 -> p1."""
    P = F.PLANK
    p0, p1 = np.array(p0, float), np.array(p1, float)
    L = float(np.linalg.norm(p1 - p0))
    n, rows = max(1, round(L / 1.28)), max(1, round(high / 0.64))
    out = []
    for i in range(n):
        for j in range(rows):
            a, b = p0 + (p1 - p0) * i / n, p0 + (p1 - p0) * (i + 1) / n
            z, h = z0 + high * j / rows, high / rows
            u = [0, 1.28] if (i + j) % 2 == 0 else [1.28, 0]
            out.append(Geo([(*a, z), (*b, z), (*b, z + h), (*a, z + h)], [(0, 1, 2, 3)], [P.uv([u[0], u[1], u[1], u[0]], [0, 0, min(0.64, h), min(0.64, h)])], P.sheet))
    g = total(out).tint(tint)
    return g.flip() if back else g


def open_crate(lod, tint=(0.62, 0.68, 0.48)):
    """Box without its lid, boards all round, straw-dark inside."""
    x, y, h = 0.43, 0.17, 0.26
    c = [(-x, -y), (x, -y), (x, y), (-x, y)]
    out = []
    for i in range(4):
        a, b = c[i], c[(i + 1) % 4]
        out.append(wall_of_boards(a, b, h).tint(*tint))
        a2, b2 = (a[0] * 0.95, a[1] * 0.88), (b[0] * 0.95, b[1] * 0.88)
        out.append(wall_of_boards(a2, b2, h, back=True).tint(0.5))
        if lod == 0:
            t = F.PLANK.uv([0, 0.8, 0.8, 0], [0.01, 0.01, 0.03, 0.03])
            out.append(Geo([(*a, h), (*b, h), (*b2, h), (*a2, h)], [(0, 1, 2, 3)], [t], F.PLANK.sheet))
    t = F.SAND.uv([0, 0.7, 0.7, 0], [0, 0, 0.3, 0.3])
    out.append(Geo([(*c[0], 0.12), (*c[1], 0.12), (*c[2], 0.12), (*c[3], 0.12)], [(0, 1, 2, 3)], [t], F.SAND.sheet).tint(0.45))
    return total(out)


def scatter_boards(n, hx, hy, seed, lift=0.12, L=(0.4, 1.1), tint=(1, 1, 1)):
    rng = rnd(seed)
    out = []
    for i in range(n):
        g = plank(rng.uniform(*L), 0.12, 0.022, seed * 9 + i).tint(*tint)
        out.append(g.at(T(rng.uniform(-hx, hx), rng.uniform(-hy, hy), rng.uniform(0.03, lift)), R('Z', rng.uniform(0, 180)), R('Y', rng.uniform(-14, 14)), R('X', rng.uniform(-20, 20))))
    return total(out)


OLIVE = (0.62, 0.68, 0.48)


def ammo():
    kind = Kind(F.K, 'ammo')
    crate = lambda lod, x, y, z, turn=0.0, t=1.0: F.K.use('crate', lod).at(T(x, y, z), R('Z', turn)).tint(t, t * 0.98, t * 0.94)
    shell = lambda lod, *m, foot=True: rounded(F.K.use('shell', lod), foot).at(*m)

    def stores(lod):
        if lod == 2:
            return total([crate(2, -0.55, 0.2, 0).map(lambda p: p * (1, 1, 3)), crate(2, 0.41, 0.23, 0).map(lambda p: p * (1, 1, 2)), crate(2, -0.45, -0.2, 0)])
        out = [crate(lod, x, y, z, turn, t) for x, y, z, turn, t in ((-0.55, 0.2, 0, 2, 0.95), (-0.52, 0.2, 0.29, -3, 1.0), (-0.57, 0.19, 0.58, 4, 0.9), (0.42, 0.24, 0, -2, 0.88), (0.4, 0.22, 0.29, 3, 1.0), (-0.45, -0.2, 0, 5, 1.0))]
        if lod < 2:
            m = T(0.55, -0.3, 0), R('Z', -9)
            out.append(open_crate(lod).at(*m))
            for i in range(4 if lod == 0 else 2):
                out.append(shell(lod, *m, T(0.3, -0.105 + i * (0.07 if lod == 0 else 0.15), 0.17), R('Y', -90)))
            out.append(plank(0.86, 0.36, 0.025, 4, sides=lod == 0).tint(*OLIVE).at(T(0.62, -0.02, 0.2), R('Z', -4), R('X', 62)))
        if lod == 0:
            for x, y in ((-0.15, -0.55), (-0.02, -0.6), (0.1, -0.52)):
                out.append(shell(0, T(x, y, 0), foot=False))
        return total(out)

    def shells(lod):
        out = []
        for i, (n, z) in enumerate(((4, 0.05), (3, 0.127), (1, 0.204)) if lod < 2 else ()):
            for j in range(n):
                q = (j - (n - 1) / 2) * (0.092 if lod < 2 else 0.25)
                out.append(shell(lod, T(-0.75, -0.28 + q, z + 0.04), R('Y', 90), R('Z', j * 50)))
        if lod < 2:
            out += [post((x, -0.6, 0.02), (x, 0.05, 0.02), 0.05) for x in (-0.62, -0.28)]
        out += [crate(lod, x, y, z, turn, t) for x, y, z, turn, t in ((0.48, 0.2, 0, 1, 1.0), (0.5, 0.21, 0.29, 5, 0.92), (-0.5, 0.42, 0, -4, 0.9), (0.55, -0.25, 0, 14, 0.96))[lod // 2:]]
        if lod < 2:
            out.append(open_crate(lod).at(T(0.42, 0.22, 0.58), R('Z', -5)))
        if lod == 0:
            out += [shell(0, T(0.35 + i * 0.13, -0.6 + 0.05 * (i % 2), 0.045), R('Z', 20 - 30 * i), R('Y', 90)) for i in range(2)]
        return total(out)

    def smashed(v, lod):
        rng = rnd(70 + v)
        out = [scatter_boards((22, 5, 1)[lod], 1.0, 0.65, 71 + v, 0.2, tint=OLIVE)]
        for i in range((7, 3, 0)[lod]):
            out.append(shell(lod, T(rng.uniform(-1, 1), rng.uniform(-0.6, 0.6), rng.uniform(0.04, 0.12)), R('Z', rng.uniform(0, 360)), R('Y', rng.uniform(75, 100))))
        for x, y, tilt in ((-0.5, 0.1, 24), (0.45, -0.1, -31)):
            g = F.K.use('crate', max(lod, 1)).at(T(x, y, 0.0), R('Z', tilt * 2), R('Y', tilt), S(1, 1.2, 0.55))
            out.append(g.map(lambda p: np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2], -0.03)], -1)).tint(0.8))
        return total(out)
    for v, make in enumerate((stores, shells)):
        kind.variant(f'v{v}', make, reach=0.5)
        kind.variant(f'v{v}x', lambda lod, v=v: smashed(v, lod), reach=0.3)
    return kind, dict(end=350, mid=38, far=120)


def fuel():
    kind = Kind(F.K, 'fuel')
    drum = lambda lod, *m: F.K.use('drum', lod).at(*m)
    can = lambda lod, x, y, z, turn=0.0, t=1.0: F.K.use('can', lod).at(T(x, y, z), R('Z', turn)).tint(t)
    TINTS = ((1, 1, 1), (1.0, 0.92, 0.8), (0.82, 0.86, 0.84), (0.95, 0.75, 0.62))

    def barrel(*m):
        g = lathe([(0, 0.33), (0.88, 0.33), (0.881, 0.0001)], F.STEEL, 4).at(R('Z', 45))
        return g.pick(i for i, q in enumerate(g.f) if len(set(map(tuple, np.round(g.v[list(q)], 3)))) > 2).at(*m)

    def row(x, y, w):
        g = box((w, 0.33, 0.44), F.STEEL).at(T(x, y, 0.22))
        return g.pick(i for i, q in enumerate(g.f) if g.v[list(q)][:, 2].max() > 0.1)

    def drums(lod):
        if lod == 2:
            return total([barrel(T(x, y, 0), R('Z', a)).tint(*TINTS[i]) for i, (x, y, a) in enumerate(((-0.72, 0.22, 20), (-0.1, 0.27, 40), (-0.42, -0.26, 60)))] + [barrel(T(0.32, 0.1, 0.29), R('Z', 24), R('Y', 90)).tint(*TINTS[3])])
        out = [drum(lod, T(x, y, 0), R('Z', a)).tint(*TINTS[i]) for i, (x, y, a) in enumerate(((-0.72, 0.22, 20), (-0.1, 0.27, 140), (-0.42, -0.26, 250)))]
        out.append(drum(lod, T(0.32, 0.1, 0.29), R('Z', 24), R('Y', 90), R('Z', 60)).tint(*TINTS[3]))
        for i, (x, y, a) in enumerate(((0.35, -0.42, 4), (0.56, -0.4, -7), (0.78, -0.42, 3), (0.62, -0.18, 86))[:(4, 3)[lod]]):
            out.append(can(max(lod, i % 2), x, y, 0, 90 + a, 1 - 0.08 * (i % 3)))
        return total(out)

    def cans(lod):
        if lod == 2:
            return total([row(-0.4, -0.25, 1.0), row(-0.4, 0.17, 1.0), row(0.62, -0.38, 0.45), barrel(T(0.58, 0.2, 0), R('Z', 10)).tint(*TINTS[1])])
        out, rng = [], rnd(5)
        for r in range(2):
            for i in range(5):
                out.append(can(max(lod, 0 if (i + r) % 3 == 0 else 1), -0.82 + i * 0.21, -0.25 + r * 0.42, 0, 90 + rng.uniform(-5, 5), rng.uniform(0.8, 1)))
        out.append(drum(lod, T(0.58, 0.2, 0), R('Z', 70)).tint(*TINTS[1]))
        out.append(tube([(0.7, 0.2, 0.8), (0.7, 0.2, 1.12)], 0.02, F.RUST, 5))
        out.append(tube([(0.7, 0.2, 1.1), (0.62, 0.03, 1.12), (0.58, -0.05, 0.9)], 0.014, F.RUST, 4, cap=False))
        out.append(tube([(0.58, 0.2, 1.05), (0.88, 0.22, 1.16)], 0.012, F.RUST, 4))
        out.append(can(lod, 0.45, -0.4, 0, 10, 0.9))
        out.append(can(1, 0.86, -0.36, 0.0, 40, 1))
        return total(out)

    def crushed(v, lod):
        rng, out = rnd(30 + v), []
        for i in range((3, 2)[v]):
            g = drum(max(lod, 1) if v == 0 and i else lod, T(0, 0, 0))
            a = rng.uniform(0, 6)

            def flat(p, a=a):
                l, side, up = p[:, 2] - 0.44, p[:, 0] * 1.35, (p[:, 1] + 0.29) / 0.58
                h = 0.17 * (0.75 + 0.35 * np.sin(l * 5 + a)) * (1 - 0.4 * np.abs(side / 0.39) ** 3)
                return np.stack([l * 1.05, side + 0.03 * np.sin(l * 9 + a), np.maximum(0, up * h)], -1)
            g = g.map(flat)
            out.append(g.at(T(-0.65 + i * 0.62, rng.uniform(-0.3, 0.3), 0), R('Z', rng.uniform(0, 180))).tint(*TINTS[i]))
        for i in range((5, 4, 1)[lod]):
            g = F.K.use('can', max(1, lod)).at(R('X', 90), S(1.12, 0.5, 1.1))
            out.append(g.at(T(rng.uniform(-0.9, 0.9), rng.uniform(-0.55, 0.55), 0.04 + 0.03 * i), R('Z', rng.uniform(0, 360)), R('Y', rng.uniform(-12, 12))))
        return total(out)
    for v, make in enumerate((drums, cans)):
        kind.variant(f'v{v}', make, angle=35, reach=0.5)
        kind.variant(f'v{v}x', lambda lod, v=v: crushed(v, lod), angle=50, reach=0.3)
    return kind, dict(end=350, mid=38, far=120)


def kitchen():
    kind = Kind(F.K, 'kitchen', 'machine')

    def whole(lod):
        out = [F.K.use('stove', lod)]
        for y in (-0.47, 0.47):
            out.append(F.K.use('wheel', lod).at(T(0.02, y, 0.36), R('X', 90 if y < 0 else -90)))
        if lod < 2:
            out.append(tube([(0.02, -0.45, 0.36), (0.02, 0.45, 0.36)], 0.03, F.RUST, 5, cap=False))
            out += [post((x, y, 0.5), (x + d, y, 0.36), 0.05).tint(0.6) for x, d in ((0.02, 0.01),) for y in (-0.27, 0.27)]
            for y in (-0.27, 0.27):
                out.append(tube([(0.7, y, 0.51), (1.42, 0.02 * y, 0.34)], 0.028, F.STEEL, 5, cap=False))
            out.append(tube([(1.38, 0, 0.36), (1.4, 0, 0.0)], 0.025, F.STEEL, 5))
            out.append(post((-0.68, 0, 0.5), (-0.7, 0, 0.0), 0.05))
        if lod == 0:
            out.append(plank(0.6, 0.34, 0.03, 3).at(T(-0.98, 0, 0.62)))
            out += [post((-0.8, y, 0.4), (-1.2, y, 0.6), 0.035) for y in (-0.14, 0.14)]
            out.append(lathe([(0.62, 0.11), (0.84, 0.125)], F.STEEL, 9).at(T(-1.05, 0.02, 0)))
            out.append(lathe([(0.63, 0.0001), (0.8, 0.118), (0.84, 0.122)], F.STEEL, 9).flip().at(T(-1.05, 0.02, 0)).tint(0.4))
        return total(out)

    def wrecked(lod):
        g = F.K.use('stove', lod).map(lambda p: np.stack([p[:, 0] * 1.08 + 0.05 * np.sin(p[:, 1] * 7), p[:, 1] * 1.15 + 0.06 * np.sin(p[:, 0] * 6 + p[:, 2] * 5), np.minimum((p[:, 2] - 0.47) * 0.62, 0.52) + 0.05 * np.sin(p[:, 0] * 4 + 1)], -1))
        out = [g.at(R('X', 7), R('Y', -4)).map(lambda p: np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2], -0.02)], -1)).tint(0.72, 0.68, 0.66)]
        out.append(F.K.use('wheel', lod).at(T(0.5, -0.85, 0.06), R('X', 4), R('Y', 6)))
        out.append(F.K.use('wheel', lod).at(T(-0.5, 0.62, 0.2), R('X', 62)))
        if lod < 2:
            out.append(tube([(-0.9, -0.7, 0.07), (-0.2, -0.95, 0.09)], 0.07, F.STEEL, 7).tint(0.8))
            out.append(tube([(0.6, 0.1, 0.15), (1.4, 0.3, 0.05)], 0.028, F.STEEL, 5))
        return total(out)
    kind.variant('v0', whole, angle=35)
    kind.variant('v0x', wrecked, angle=40)
    return kind, dict(end=450, mid=45, far=150)


def radio():
    kind = Kind(F.K, 'radio')

    def aerial(foot, tip, lod):
        out = [tube([foot, (np.array(foot) + tip) / 2, tip], [0.022, 0.016, 0.009], F.STEEL, (5, 3)[min(lod, 1)], cap=False)]
        if lod == 0:
            m = np.array(foot) * 0.35 + np.array(tip) * 0.65
            for a in (0.3, 2.4, 4.5):
                out.append(F.rope(m, (foot[0] + math.cos(a) * 0.9, foot[1] + math.sin(a) * 0.9 * 0.7, 0.02), 1, 0.006))
        return total(out)

    def whole(lod):
        top = 0.72
        out = [plank(1.3, 0.62, 0.035, 2, sides=lod < 2).at(T(0, 0.05, top))]
        if lod < 2:
            for s in (-1, 1):
                out.append(post((s * 0.52, -0.18, top - 0.03), (s * 0.56, 0.3, 0.0), 0.045))
                out.append(post((s * 0.52, 0.28, top - 0.03), (s * 0.56, -0.2, 0.0), 0.045))
        out.append(F.K.use('radio', lod).at(T(-0.3, 0.12, top)))
        out.append(F.K.use('radio', max(lod, 1)).at(T(0.2, 0.14, top), R('Z', -6), S(0.78, 0.9, 0.72)).tint(0.85, 0.9, 0.8))
        if lod < 2:
            t = F.CANVAS.uv([0.1, 0.5, 0.5, 0.1], [0.36, 0.36, 0.62, 0.62])
            out.append(Geo([(0.12, -0.24, top + 0.006), (0.52, -0.2, top + 0.006), (0.5, 0.0, top + 0.006), (0.1, -0.05, top + 0.006)], [(0, 1, 2, 3)], [t], F.CANVAS.sheet))
            out.append(F.K.use('can', lod).at(T(0.35, 0.3, 0)).tint(0.8))
            out.append(F.K.use('crate', lod).at(T(0.0, -0.32, 0.0), R('Z', 82), S(0.72, 1, 1.25)))
        out.append(aerial((-0.72, 0.36, 0), (-0.76, 0.38, 3.3), lod))
        if lod == 0:
            out.append(F.rope((-0.72, 0.36, 1.1), (-0.5, 0.2, top + 0.25), 0, 0.008).tint(0.3))
        return total(out)

    def wrecked(lod):
        out = [plank(1.25, 0.6, 0.035, 2, sides=lod < 2).at(T(0.05, 0.0, 0.2), R('Z', 14), R('X', 13), R('Y', -8))]
        out.append(F.K.use('radio', lod).at(T(-0.4, -0.3, 0.0), R('Z', 40), R('X', 28), S(1.05, 1.05, 0.6)))
        if lod < 2:
            out.append(F.K.use('crate', 1).at(T(0.45, 0.25, 0), R('Z', 60), S(0.75, 1.1, 0.5)))
            out.append(scatter_boards((9, 4)[lod], 0.7, 0.45, 12, 0.12, (0.3, 0.7)))
            out.append(tube([(-0.7, 0.4, 0.04), (0.3, 0.55, 0.12), (1.1, 0.2, 0.03)], [0.022, 0.015, 0.008], F.STEEL, 4, cap=False))
        return total(out)
    kind.variant('v0', whole, reach=0.5)
    kind.variant('v0x', wrecked, reach=0.3)
    return kind, dict(end=350, mid=38, far=120)


def mgnest():
    kind = Kind(F.K, 'mgnest')

    def ring(lod, courses, seed):
        rng, out = rnd(seed), []
        for r in range(courses):
            for j in range(8 - r % 2):
                a = (j - (7 - r % 2) / 2) / 7 * math.radians(236)
                gap = r == courses - 1 and abs(a) < 0.35
                if gap:
                    continue
                x, y = 1.36 * math.sin(a), 0.32 - 1.05 * math.cos(a)
                yaw = math.degrees(math.atan2(1.05 * math.sin(a), 1.36 * math.cos(a)))
                tint, i = F.tone(rng), int(rng.integers(0, F.BAGS - 1))
                m = [T(x, y, F.BH / 2 + r * F.STEP - 0.01), R('Z', yaw + rng.uniform(-4, 4)), S(1.17, 1.0, 1.0 if r == courses - 1 else 1.2)]
                top = r == courses - 1 or (r == courses - 2 and abs(a) < 0.55)
                if lod == 1 and r < courses - 2:
                    continue
                if lod == 0:
                    g = F.bag(i, [0, 0.16, 0.38, 0.62, 0.84, 1]) if top else F.bag(i, [0, 0.141, 0.38], pinch=True, ends=0.07) + F.bag(i, [0, 0.141, 0.38], pinch=True, ends=0.07).at(R('Z', 180))
                elif lod == 1:
                    g = F.bag_card(i, 0.02, 0.38) + F.bag_card(i, 0.02, 0.38).at(R('Z', 180)) + (F.bag_card(i, 0.38, 0.62) if top else Geo())
                else:
                    continue
                out.append(g.at(*m).tint(*tint))
        if lod == 0:
            n, h = 6, (courses - 1) * F.STEP
            o, q = ([((1.36 + d) * math.sin(b), 0.32 - (1.05 + d) * math.cos(b)) for b in np.radians(np.linspace(-118, 118, n + 1))] for d in (0.1, -0.1))
            t = F.SAND.uv([0, 0.6, 0.6, 0], [0, 0, h, h])
            side = lambda a, b: Geo([(*a, 0), (*b, 0), (*b, h), (*a, h)], [(0, 1, 2, 3)], [t], F.SAND.sheet).tint(0.4)
            for i in range(n):
                out += [side(o[i], o[i + 1]), side(q[i + 1], q[i]), Geo([(*o[i], h), (*o[i + 1], h), (*q[i + 1], h), (*q[i], h)], [(0, 1, 2, 3)], [t], F.SAND.sheet).tint(0.4)]
            out += [side(q[0], o[0]), side(o[n], q[n])]
        if lod:
            W = F.K.reg['wall']
            q = [((1.36 + d) * math.sin(b), 0.32 - (1.05 + d) * math.cos(b)) for d in (0.17, -0.17) for b in np.radians([-118, -60, 0, 60, 118])]
            for i in range(4):
                h = (courses if lod == 2 else courses - 1) * F.STEP
                for a, b, flip in ((q[i], q[i + 1], False), (q[5 + i], q[6 + i], True)):
                    g = Geo([(*a, 0), (*b, 0), (*b, h), (*a, h)], [(0, 1, 2, 3)], [W.uv([0.2, 1.6, 1.6, 0.2], [0, 0, h, h])], 0)
                    out.append(g.flip() if flip else g)
                g = Geo([(*q[i], h), (*q[i + 1], h), (*q[6 + i], h), (*q[5 + i], h)], [(0, 1, 2, 3)], [W.uv([0.2, 1.6, 1.6, 0.2], [0.2, 0.2, 0.5, 0.5])], 0)
                out.append(g)
            for a, b in ((q[5], q[0]), (q[4], q[9])):
                out.append(Geo([(*a, 0), (*b, 0), (*b, h), (*a, h)], [(0, 1, 2, 3)], [W.uv([0.2, 0.7, 0.7, 0.2], [0, 0, h, h])], 0))
        return total(out)

    def gun(lod):
        z = 0.66
        out = [F.K.use('mg', lod).at(T(0, -0.32, z), R('Z', 84), R('Y', 2))]
        if lod < 2:
            for a in ((-0.34, -0.42), (0.36, -0.36), (0.02, 0.42)):
                out.append(tube([(0, -0.28, z - 0.07), (a[0], a[1], 0.02)], 0.016, F.STEEL, (4, 3)[lod], cap=False))
        if lod == 0:
            out.append(F.K.use('can', 1).at(T(-0.24, -0.2, 0.36), S(0.75, 0.7, 0.5)))
        return total(out)

    def whole(lod):
        if lod == 2:
            return ring(lod, 4, 3)
        out = [ring(lod, 4, 3), gun(lod)]
        if lod < 2:
            out.append(F.K.use('crate', 1).at(T(0.62, 0.3, 0), R('Z', 70)))
        return total(out)

    def crushed(lod):
        h = F.heap(1.75, 1.15, 0.24, 77)
        g = F.pile(h, 1.7, 1.1, (9, 5, 4)[lod], (6, 3, 3)[lod], F.SAND)
        if lod == 2:
            return g
        return total([g, F.strewn((21, 20)[lod], h, 1.4, 0.8, lod, 78), F.K.use('mg', max(lod, 1)).at(T(0.2, -0.3, 0.38), R('Z', 40), R('X', 70), R('Y', 9))])
    kind.variant('v0', whole, angle=60)
    kind.variant('v0x', crushed, angle=60)
    return kind, dict(end=700, mid=45, far=180)


def wire():
    kind = Kind(F.K, 'wire')

    def strand(a, b, sag, lod, r=0.005):
        n = 2 if sag and lod < 2 else 1
        a, b = np.array(a, float), np.array(b, float)
        path = [a + (b - a) * t - np.array([0, 0, 4 * sag * t * (1 - t)]) for t in np.linspace(0, 1, n + 1)]
        return tube(path, r * (1, 1.3, 2)[lod], F.RUST, 3, cap=False, stretch=0.2), path

    def barbs(path, step, rng):
        out = []
        L = sum(np.linalg.norm(q - p) for p, q in zip(path, path[1:]))
        for s in np.arange(step * rng.uniform(0.3, 1), L, step):
            t = s / L * (len(path) - 1)
            i = min(int(t), len(path) - 2)
            p, d = path[i] + (path[i + 1] - path[i]) * (t - i), unit(path[i + 1] - path[i])
            a = unit(np.cross(d, rng.normal(size=3)))
            uv = F.RUST.uv([0.1, 0.12, 0.11], [0.1, 0.1, 0.12])
            v = [p - d * 0.006 - a * 0.026, p + d * 0.006 - a * 0.026, p + a * 0.028]
            out += [Geo(v, [(0, 1, 2)], [uv], F.RUST.sheet), Geo(v, [(2, 1, 0)], [uv], F.RUST.sheet)]
        return out

    def fence(lod, low):
        """`low`: trodden down."""
        rng, out = rnd(9), []
        X = (-1.95, 0.0, 1.95)
        tops = [np.array([x + (rng.uniform(-0.3, 0.3) if low else rng.uniform(-0.03, 0.03)), rng.uniform(-0.5, 0.5) if low else rng.uniform(-0.03, 0.03), rng.uniform(0.2, 0.38) if low else 1.06]) for x in X]
        feet = [np.array([x, 0, -0.06]) for x in X]
        for i, (a, b) in enumerate(zip(feet, tops)):
            m = (a + b) / 2 + (np.array([0.1, 0.12, 0.05]) if low else 0)
            out.append(tube([a, m, b] if low and lod < 2 else [a, b], 0.02, F.RUST, (4, 3, 3)[lod], cap=False))
        at = lambda i, t: feet[i] + (tops[i] - feet[i]) * t
        lines = [(at(i, t), at(i + 1, t), 0.05 if not low else 0.02) for i in (0, 1) for t in ((0.36, 0.66, 0.97) if lod < 2 else (0.97, 0.45))][:3 if lod == 2 else None]
        for s in (-1, 1):
            peg = [np.array([x + 0.1, s * 0.58, 0.02]) for x in X]
            if lod < 2:
                lines += [(at(i, 0.97), peg[i], 0) for i in range(3)]
                mid = [at(i, 0.97) * 0.5 + peg[i] * 0.5 for i in range(3)]
                lines += [(mid[i], mid[i + 1], 0.03) for i in (0, 1)]
                if lod == 0:
                    lines += [(peg[i] * 0.8 + at(i, 0.97) * 0.2, peg[i + 1] * 0.8 + at(i + 1, 0.97) * 0.2, 0.02) for i in (0, 1)]
                    lines += [(at(i, 0.97), peg[i + 1], 0.04) for i in (0, 1)]
        for a, b, sag in lines:
            g, path = strand(a, b, sag, lod)
            out.append(g)
            if lod == 0:
                out += barbs(path, 0.21, rng)
        return total(out).map(lambda p: np.stack([p[:, 0], p[:, 1], np.maximum(p[:, 2], -0.06)], -1)).tint(0.6)
    kind.variant('v0', lambda lod: fence(lod, False), ground=False, floor=0.8)
    kind.variant('v0x', lambda lod: fence(lod, True), ground=False, floor=0.8)
    return kind, dict(end=220, mid=40, far=110)


def trench():
    """Breastwork: earth thrown up to the front, boards and posts behind it, duckboards to stand on."""
    kind = Kind(F.K, 'trench')

    def bank(lod, high, seed, y0=-0.85, y1=0.12, mound=False):
        def f(u, v):
            x, y = (u * 2 - 1) * 2.0, y0 + (y1 - y0) * v
            p = np.stack([x, y, 0 * x + seed], -1)
            z = high * smooth(0.0, 0.72, v) * (1 + 0.12 * noise(p, 0.7, 3)) + 0.05 * noise(p, 0.25, 4) * (v > 0.05)
            z = z * np.sin(np.minimum(1, (1 - v) / 0.55) * math.pi / 2) if mound else np.where(v > 0.99, 0.965, z)
            x = x * (1 - 0.16 * np.clip(z, 0, high) / high)
            return np.stack([x, y, np.where((v < 0.01) | (mound & (v > 0.99)), -0.06, z)], -1)
        nx, ny = ((8, 6), (4, 4), (4, 2))[lod]
        g = grid(f, nx, ny, F.DIRT, (0, 0), normal=lod == 0)
        for i, q in enumerate(g.f):
            t = np.stack([np.array(q) % (nx + 1) / nx * 4, np.array(q) // (nx + 1) / ny * 2], -1)
            c = np.floor(t.mean(0))
            t = np.where(c % 2 == 1, 1 - (t - c), t - c)
            g.uv[i] = F.DIRT.uv(t[:, 0] * F.DIRT.w, t[:, 1] * F.DIRT.h)
        ends = []
        for s in (-1, 1):
            ys = np.linspace(y0, y1, ny + 1)
            top = [tuple(f(np.array([(s + 1) / 2]), np.array([(y - y0) / (y1 - y0)]))[0]) for y in ys]
            p = [(s * 2.0, y0, -0.06), (s * 2.0, y1, -0.06)] + top[:0:-1]
            t = F.DIRT.uv([max(0, min(0.9, q[1] - y0)) for q in p], [max(0, min(0.84, q[2])) for q in p])
            ends.append(Geo(p, [tuple(range(len(p))) if s > 0 else tuple(range(len(p)))[::-1]], [t if s > 0 else t[::-1]], F.DIRT.sheet))
        return total([g, *ends])

    def whole(v, lod):
        out = [bank(lod, 0.9, v * 7), wall_of_boards((1.86, 0.13), (-1.86, 0.13), 0.96, tint=0.92)]
        if lod < 2:
            out += [post((x, 0.18, -0.05), (x + 0.02, 0.17, h), 0.09, tint=0.8) for x, h in zip((-1.8, -0.62, 0.6, 1.82), (1.02, 1.1, 1.0, 1.06))]
            rng = rnd(11 + v)
            slats = (13, 5)[lod]
            for i in range(slats):
                if v == 1 and i in (4, 5):
                    continue
                out.append(plank(0.5, 0.13 if lod == 0 else 0.3, 0.03, 40 + i, sides=False).at(T(-1.85 + i * 3.7 / (slats - 1), 0.52, 0.09), R('Z', 90 + rng.uniform(-3, 3))).tint(rng.uniform(0.7, 0.95)))
            out += [post((-1.95, y, 0.03), (1.95, y, 0.03), 0.06, tint=0.6) for y in (0.36, 0.7)]
        if lod == 0:
            rng = rnd(3 + v)
            for i in range(5 if v == 0 else 3):
                out.append(F.bag(int(rng.integers(0, 4)), [0.05, 0.25, 0.5, 0.75, 0.95]).at(T(-1.35 + i * 0.66, -0.16, 0.95), R('Z', rng.uniform(-9, 9))).tint(*F.tone(rng)))
            if v == 1:
                out.append(F.K.use('crate', 1).at(T(1.3, 0.42, 0.1), R('Z', 6)))
                for j in range(4):
                    out.append(post((0.55, 0.26, 0.24 + j * 0.22), (0.95, 0.26, 0.24 + j * 0.22), 0.035))
                out += [post((x, 0.27, 0.05), (x, 0.24, 1.14), 0.05) for x in (0.55, 0.95)]
        elif lod == 1:
            for i in range(5 if v == 0 else 3):
                out.append((F.bag_card(i % 4, 0.1, 0.5) + F.bag_card(i % 4, 0.5, 0.9)).at(T(-1.35 + i * 0.66, -0.16, 0.98)))
        return total(out)

    def broken(v, lod):
        g = bank(lod, 0.42, 30 + v, -1.0, 0.8, True)
        out = [g]
        if lod < 2:
            rng = rnd(90 + v)
            out.append(scatter_boards((16, 7)[lod], 1.7, 0.6, 91 + v, 0.46, (0.6, 1.25)))
            out += [post((x, 0.35, 0.1), (x + rng.uniform(-0.3, 0.3), 0.35 + rng.uniform(-0.4, 0.4), 0.62), 0.085, tint=0.75) for x in (-1.5, -0.2, 1.3)]
        if lod == 0:
            for i in range(4):
                out.append(F.bag(F.BAGS - 1 if i % 2 else i, [0.07, 0.25, 0.5, 0.75, 0.93]).at(T(rng.uniform(-1.6, 1.6), rng.uniform(-0.6, 0.3), 0.36), R('Z', rng.uniform(0, 180)), S(1.1, 1.15, 0.7)).tint(*F.tone(rng)))
        return total(out)
    for v in (0, 1):
        kind.variant(f'v{v}', lambda lod: whole(v, lod), angle=50)
        kind.variant(f'v{v}x', lambda lod: broken(v, lod), angle=50)
    return kind, dict(end=700, mid=45, far=180)


def camonet():
    """Net over a parking place: high in the middle, tied down at the corners, ragged at the rim."""
    kind = Kind(F.K, 'camonet')
    X, Y = 4.0, 3.3
    POLES = ((-2.3, -1.5, 3.0), (2.4, -1.6, 2.9), (-2.2, 1.6, 2.8), (2.3, 1.5, 3.1), (0.1, -0.1, 3.35))

    def high(x, y):
        z = np.zeros_like(x) + 1.0
        for a, b, h in POLES:
            d = np.hypot(x - a, y - b)
            z = np.maximum(z, h - 0.62 * d ** 1.15 + 0.12 * d)
        e = np.maximum(np.abs(x) / X, np.abs(y) / Y)
        return z - 1.15 * smooth(0.72, 1.0, e) + 0.05 * noise(np.stack([x, y, 0 * x], -1), 0.8, 4)

    def sheet(lod, h, seed, gone=0.0):
        nx, ny = ((13, 11), (7, 6), (3, 3))[lod]
        rng = rnd(seed)

        def f(u, v):
            x, y = (u * 2 - 1) * X, (v * 2 - 1) * Y
            p = np.stack([x, y, 0 * x + seed], -1)
            rim = smooth(0.8, 1.0, np.maximum(np.abs(u * 2 - 1), np.abs(v * 2 - 1)))
            wob = np.stack([noise(p, 0.9, 3), noise(p, 0.9, 5)], -1) * (0.12 + 0.2 * rim)[:, None]
            x, y = x + wob[:, 0], y + wob[:, 1]
            return np.stack([x, y, h(x, y)], -1)
        g = grid(f, nx, ny, F.GARN, (0, 0))
        tri, uv = [], []
        for q in g.f:
            i, j = q[0] % (nx + 1), q[0] // (nx + 1)
            for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3])) if (i + j) % 2 else ((q[0], q[1], q[3]), (q[1], q[2], q[3])):
                edge = i in (0, nx - 1) or j in (0, ny - 1)
                if lod < 2 and rng.random() < (0.28 if edge else gone):
                    continue
                tri.append(t)
                p = g.v[list(t)][:, :2]
                c = np.floor(p.mean(0) / (F.GARN.w, F.GARN.h))
                a = p - c * (F.GARN.w, F.GARN.h)
                a = np.where(c % 2 == 1, (F.GARN.w, F.GARN.h) - a, a)
                uv.append(F.GARN.uv(np.clip(a[:, 0], 0, F.GARN.w), np.clip(a[:, 1], 0, F.GARN.h)))
        g = Geo(g.v, tri, uv, F.GARN.sheet).pick(range(len(tri)))
        return g + g.at(T(0, 0, -0.03)).flip().tint(0.55)

    def whole(lod):
        out = [sheet(lod, high, 1)]
        if lod < 2:
            out += [F.pole((x, y, -0.1), (x * 0.99, y * 0.99, h + 0.05), 0.045, (6, 3)[lod]) for x, y, h in POLES]
        if lod == 0:
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1), (0, -1), (0, 1)):
                a = np.array([x * X * 0.93, y * Y * 0.93])
                z = float(high(a[:1], a[1:])[0])
                out.append(F.rope((*a, z), (x * (X + 0.7), y * (Y + 0.6), 0.02), 1, 0.012))
        return total(out)

    def fallen(lod):
        def h(x, y):
            p = np.stack([x, y, 0 * x], -1)
            e = np.minimum(1.06 - np.abs(x) / X, 1.06 - np.abs(y) / Y)
            return smooth(0, 0.5, e) * (0.16 + 0.5 * np.maximum(0, noise(p, 1.6, 8)) + 0.12 * noise(p, 0.6, 2)) + 0.5 * np.exp(-((x + 1.9) ** 2 + (y - 0.9) ** 2) * 1.6) * (e > 0) - 0.03 * (e < 0.1)
        g = sheet(lod, h, 5, 0.04)
        up = normals(g)
        out = [g.pick(i for i, q in enumerate(g.f) if np.cross(g.v[q[1]] - g.v[q[0]], g.v[q[2]] - g.v[q[0]])[2] > 0)]
        if lod < 2:
            out += [F.pole(a, b, 0.045, (6, 3)[lod]) for a, b in (((-3.4, -0.6, 0.1), (-0.5, 0.4, 0.36)), ((0.6, -2.3, 0.08), (2.9, -0.6, 0.22)), ((-1.9, 0.9, 0.0), (-1.8, 0.85, 0.95)), ((1.0, 2.4, 0.1), (3.3, 1.3, 0.16)))]
        return total(out)
    kind.variant('v0', whole, angle=60, reach=1.5, floor=0.6)
    kind.variant('v0x', fallen, angle=60, floor=0.6)
    return kind, dict(end=900, mid=60, far=240)


def clods():
    """Earth thrown out of a shell hole: a low broken ring, lumps and splinters round it."""
    kind = Kind(F.K, 'clods')

    def ring(v, lod, left=1.0):
        n, m = (18, 10, 7)[lod], (4, 3, 2)[lod]
        R0, R1 = 0.75, 1.65

        def f(u, w):
            a = u * TAU
            p = np.stack([np.cos(a) * 2, np.sin(a) * 2, 0 * a + v * 5], -1)
            r = R0 + (R1 - R0) * w + 0.22 * noise(p, 1.0, 3) * (0.3 + w)
            q = np.stack([r * np.cos(a), r * np.sin(a), 0 * a], -1)
            z = 0.24 * np.sin(np.clip(w * 1.15, 0, 1) ** 0.75 * math.pi) * (0.55 + 0.6 * np.maximum(0, noise(p, 0.9, 7) + 0.4)) + 0.05 * noise(q, 0.3, 4) * np.sin(w * math.pi)
            return np.stack([q[:, 0], q[:, 1], np.where((w < 0.01) | (w > 0.99), -0.05, z)], -1)
        g = weld(grid(f, n, m, F.DIRT, (0, 0)))
        g = g if normals(g)[:, 2].mean() > 0 else g.flip()
        for i, q in enumerate(g.f):
            p = g.v[list(q)][:, :2]
            c = np.floor(p.mean(0) / (F.DIRT.w, F.DIRT.h))
            a = p - c * (F.DIRT.w, F.DIRT.h)
            a = np.where(c % 2 == 1, (F.DIRT.w, F.DIRT.h) - a, a)
            g.uv[i] = F.DIRT.uv(np.clip(a[:, 0], 0, F.DIRT.w), np.clip(a[:, 1], 0, F.DIRT.h))
        out, rng = [g], rnd(20 + v)
        for i in range((20, 4, 0)[lod]):
            a, r, s = rng.uniform(0, TAU), rng.uniform(0.9, 1.85), rng.uniform(0.07, 0.2)
            c = chunk((s * 1.3, s, s * 0.8), F.DIRT, 300 + v * 40 + i, 2, 0.12)
            out.append(c.at(T(r * math.cos(a), r * math.sin(a), 0.06 + s * 0.2), R('Z', rng.uniform(0, 360)), R('X', rng.uniform(-30, 30))))
        if lod == 0 and v:
            out.append(scatter_boards(5, 1.2, 1.2, 25, 0.16, (0.25, 0.6)))
        return total(out).map(lambda p: p * (1, 1, left))
    for v in (0, 1):
        kind.variant(f'v{v}', lambda lod, v=v: ring(v, lod), angle=70)
        kind.variant(f'v{v}x', lambda lod, v=v: ring(v, lod, 0.42), angle=70)
    return kind, dict(end=260, mid=35, far=110)


def fieldsign():
    kind = Kind(F.K, 'fieldsign')

    def stand(lod):
        out = [F.K.use('sign', 0).at(T(0, -0.045, 1.32), R('Y', 1.5))]
        out += [post((x, 0, -0.15), (x * 1.01, 0, 1.66), 0.07) for x in (-0.38, 0.4)]
        if lod == 0:
            out.append(post((-0.4, 0.05, 0.1), (0.4, 0.05, 0.75), 0.05))
        return total(out)

    def lying(lod):
        g = [F.K.use('sign', 0).at(T(1.25, 0.05, 0.13), R('Z', 82), R('X', -84), R('Y', 5)).tint(0.85)]
        g += [post((0.75, y, 0.05), (1.7, y * 1.1, 0.09), 0.07) for y in (-0.36, 0.38)]
        if lod == 0:
            g += [post((0, y, -0.1), (0.12, y, 0.24), 0.07) for y in (-0.38, 0.4)]
            g.append(scatter_boards(3, 0.3, 0.4, 5, 0.06, (0.2, 0.45)))
        return total(g)
    kind.variant('v0', stand)
    kind.variant('v0x', lying)
    return kind, dict(end=350, mid=60, far=150, topple=True)


KINDS = dict(ammo=ammo, fuel=fuel, kitchen=kitchen, radio=radio, mgnest=mgnest, wire=wire, trench=trench, camonet=camonet, clods=clods, fieldsign=fieldsign)
