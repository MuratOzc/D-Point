"""Telegraph pole, lattice pylon, snow pole. The wires hang on WIRE_POINTS and PYLON_POINTS."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

WIRE = ((-0.86, 7.62), (0.0, 8.12), (0.86, 7.62))
ARMS = ((-2.9, 17.2), (-2.2, 20.2), (2.2, 20.2), (2.9, 17.2))

TAR = Mat('beam_old', 1.1, turn=True, tint=0x6a5a48, keep=0.5, edge=0.4, edge_w=0.004, dirt=0.7, spread=0.12, streak=0.45, foot=0.25, foot_c=0x2a221a)
CROSSARM = OLD.but(tint=0x786a58, streak=0.5)
PORCELAIN = Mat('zinc', 1.0, tint=0xd6dccf, keep=0.0, contrast=0.2, rough=(0.12, 0.28), bump=0.1, edge=0, dirt=0.7, streak=0.2, spread=0.02)
TANKGREY = STEEL.but(paint=0x6f7a70, cover=0.88, rust=0.3, streak=0.4, relief=ribs('v', 0.10, 0.010, 0.12, 0.72))
ENAMEL = print_('mines', edge=0.2)


def insulator(lod):
    """Porcelain bell on its pin; the wire lies on its top, z = 0."""
    if lod == 2:
        return Geo()
    prof = [(0.0, -0.16), (0.062, -0.155), (0.042, -0.095), (0.060, -0.085), (0.040, -0.035), (0.046, 0.0), (0, 0.012)] if lod == 0 else [(0, -0.16), (0.062, -0.15), (0, 0.012)]
    return lathe('bell', prof, PORCELAIN, pick(lod, 8, 4), d=1.4)


def transformer(lod):
    n = pick(lod, 12, 7, 4)
    g = lathe('kettle', [(0, 0), (0.25, 0), (0.27, 0.05), (0.27, 0.82), (0.28, 0.84), (0.28, 0.88), (0.10, 0.96), (0, 0.97)], TANKGREY, n, tol=pick(lod, 0, 0.03, 0.08))
    if lod == 0:
        for s in (-1, 1):
            g += lathe('bushing', [(0.045, 0), (0.06, 0.04), (0.035, 0.07), (0.05, 0.10), (0.025, 0.15), (0, 0.19)], PORCELAIN, 7).at(s * 0.12, 0, 0.92)
    return g


def pole(v, lod, x):
    n, H = pick(lod, 9, 6, 3), 8.0
    r = lambda z: 0.155 - 0.055 * z / H
    wood = lambda a, b: tube('mast' if lod < 2 else 'mastfar', [(0, 0, a), (0, 0, (a + b) / 2), (0, 0, b)], [r(a), r((a + b) / 2), r(b)], TAR, n, None, folds=pick(lod, 2, 2, 1), tol=pick(lod, 0, 0, 0.1), d=pick(lod, 1, 1, 0.15))

    def head(hang=False):
        g = box('crossarm', 2.0, 0.10, 0.12, CROSSARM, pick(lod, 0.012, 0), end=RAW if lod < 2 else None).at(0, -0.07, H - 0.62)
        if lod == 2:
            return g
        g += lathe('zinccap', [(0.115, -0.03), (0.115, 0.01), (0, 0.06)], ZINC, n).at(0, 0, H)
        for s in (-1, 1):
            if lod == 0:
                g += bar('brace', (s * 0.62, -0.13, H - 0.66), (0, -0.13, H - 1.25), 0.014, RUST, 4, turn=0.5)
        for a, z in WIRE:
            y = -0.04 if a else 0.0
            if hang and a > 0:
                continue
            g += insulator(lod).at(a, y, z)
            g += bar('pin' if a else 'pintop', (a, y, H - 0.58 if a else H - 0.02), (a, y, z - 0.10), 0.013, RUST, pick(lod, 4, 3))
        return g

    def extra():
        g = Geo()
        if lod == 0 and v in (0, 2, 3):
            g += card('plate', 0.16, 0.20, print_('stencil1'), 1.2, back=False).at(0, -0.150, 2.05)
        if v == 3:
            g += transformer(lod).at(0.44, 0, H - 2.55)
            if lod < 2:
                for z in (H - 2.35, H - 1.85):
                    g += box('hanger', 0.34, 0.10, 0.06, RUST, skip='-x +x').at(0.20, 0, z)
            if lod == 0:
                for s in (-1, 1):
                    g += tube('lead', [(0.44 + s * 0.12, 0, H - 1.46), (0.44 + s * 0.16, -0.03, H - 1.05), (0.44 + s * 0.40, -0.12, H - 0.42)], 0.008, RUBBER, 3)
        if v == 1 and lod < 2:
            for i in range(pick(lod, 12, 6)):
                s = 1 if i % 2 else -1
                g += bar('rung', (s * 0.10, 0, 2.6 + i * 0.38 * pick(lod, 1, 2)), (s * 0.27, 0, 2.62 + i * 0.38 * pick(lod, 1, 2)), 0.011, RUST, 3)
        if v == 2 and lod < 2:
            g += box('switchbox', 0.26, 0.16, 0.38, TANKGREY.but(relief=None), pick(lod, 0.012, 0), skip='+y').at(0, -0.21, 1.55)
            if lod == 0:
                g += bar('conduit', (0.05, -0.16, 1.74), (0.05, -0.13, H - 0.7), 0.016, RUST, 3) + bar('conduit', (0, -0.18, 0), (0, -0.18, 1.36), 0.022, RUST, 3)
        if v == 4 and lod < 2:
            g += box('stub', 0.20, 0.17, 1.95, CONCRETE, pick(lod, 0.015, 0), grain=2, skip='-z').at(0, 0.225, 0.95)
            if lod == 0:
                for z in (0.62, 1.55):
                    g += lathe('band', [(0.175, -0.035), (0.175, 0.035)], RUST, 8).at(T(0, 0.02, z)) + box('clamp', 0.25, 0.02, 0.07, RUST).at(0, 0.317, z)
        return g
    if not x:
        return wood(-0.3, H) + head() + extra()
    cut = 0.75
    g = snapped('mast.s0' if lod < 2 else 'mastfar', [(0, 0, -0.2), (0.02, 0, cut)], [r(0), r(cut)], TAR, RAW, n, 0.55)
    fall = T(0.20, 0.03, 0.80) @ R('Z', 4) @ R('Y', 95.2) @ T(0, 0, -cut)
    long = snapped('mastlong' if lod < 2 else 'mastfar', [(0, 0, H), (0, 0, (H + cut) / 2), (0, 0, cut)], [r(H), r((H + cut) / 2), r(cut)], TAR, RAW, n, 0.6, 3, folds=pick(lod, 2, 2, 1))
    top = head(True)
    g += (long + top).at(fall @ R('Z', 90))
    if v == 3:
        if lod < 2:
            g += lay(transformer(lod).at(R('X', 78) @ R('Z', 40))).at(5.6, -0.75, 0)
            g += grid('oil', 6, 1, lambda u, w: (5.2 + 0.9 * w * np.cos(u * math.tau), -1.1 + 0.65 * w * -np.sin(u * math.tau), 0.03 + 0 * u), 1.0, 0.8, RUBBER.but(rough=(0.1, 0.25), tint=0x15120e), back=False, d=0.3)
    if lod == 0:
        for i in range(7):
            g += box('splinter', 0.25 + 0.3 * rnd(i, 1), 0.035, 0.02, RAW).at(T(0.2 + 1.0 * rnd(i, 2), 0.9 * (rnd(i, 3) - 0.5), 0.02) @ R('Z', 180 * rnd(i, 4)))
        g += insulator(0).at(T(7.9, 0.95, 0.06) @ R('Y', 80))
    if v == 2 and lod < 2:
        g += lay(box('switchbox', 0.26, 0.16, 0.38, TANKGREY.but(relief=None)).at(R('X', 84) @ R('Z', 20))).at(0.7, -0.55, 0)
    if v == 4 and lod < 2:
        g += box('stub', 0.20, 0.17, 1.95, CONCRETE, pick(lod, 0.015, 0), grain=2, skip='-z').at(T(0, 0.23, 0.62) @ R('X', -5))
    return g


LATTICE = STEEL.but(tint=0x7c8480, keep=0.25, rust=0.32, streak=0.35, dirt=0.4)


def pylon(v, lod, x):
    H, knee, foot, neck = 22.0, 17.16, 1.35, 0.34
    W = lambda z: foot - (foot - neck) * min(1, z / knee) if z <= knee else neck - (neck - 0.10) * (z - knee) / (H - knee)
    levels = pick(lod, [0, 3.0, 5.7, 8.1, 10.3, 12.3, 14.1, 15.7, knee, 18.6, 20.4, H], [0, 3.0, 5.7, 8.1, 10.3, 12.3, 14.1, 15.7, knee, 19.5, H], [0, 5.0, 9.6, 13.6, knee, H])
    g = Geo()

    def leg(a, b, w):
        if lod == 0:
            return rail(f'angle{w}', ell(w, w * 0.14), a, b, LATTICE, cap=False, L=3.95)
        return bar(f'round{w}{lod}', a, b, w * 0.55, LATTICE, 3, d=0.3)
    corner = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    for i, (z0, z1) in enumerate(zip(levels, levels[1:])):
        w0, w1 = W(z0), W(z1)
        for q in range(4):
            (ax, ay), (bx, by) = corner[q], corner[(q + 1) % 4]
            g += leg((ax * w0, ay * w0, z0 - (0.2 if i == 0 else 0)), (ax * w1, ay * w1, z1), 0.13 if z0 < 8 else 0.10)
            if lod == 2 and z1 > knee:
                continue
            g += leg((ax * w0, ay * w0, z0), (bx * w1, by * w1, z1), 0.06)
            if lod < 2:
                g += leg((bx * w0, by * w0, z0), (ax * w1, ay * w1, z1), 0.06)
            if i and lod == 0:
                g += leg((ax * w0, ay * w0, z0), (bx * w0, by * w0, z0), 0.06)
    for y, w in ((17.9, 2.9), (20.9, 2.2)):
        c = W(y)
        for s in (-1, 1):
            tip = (s * w, 0, y)
            for q in (-1, 1):
                g += leg((s * c, q * c, y), tip, 0.08)
                if lod < 2:
                    g += leg((s * W(y + 0.7), q * W(y + 0.7), y + 0.7), tip, 0.06)
                if lod == 0:
                    g += leg((s * (c + w) / 2, q * c / 2, y), (s * (c + W(y + 0.7)) * 0.75 + s * 0.25 * w, q * W(y + 0.7) * 0.6, y + 0.45), 0.05)
            if lod == 2:
                g += leg((0, 0, y + 0.7), tip, 0.06)
            if lod == 0:
                g += leg((s * (c + w) / 2, -c / 2, y), (s * (c + w) / 2, c / 2, y), 0.05)
    for a, z in ARMS:
        if lod == 0:
            g += lathe('string', [(0, 0)] + [q for i in range(5) for q in ((0.085, 0.05 + i * 0.12), (0.03, 0.10 + i * 0.12))] + [(0, 0.68)], PORCELAIN.but(tint=0x6a7f74), 7, d=0.8).at(a, 0, z)
        else:
            g += lathe('stringfar', [(0.07, 0), (0.06, 0.6), (0, 0.68)], PORCELAIN.but(tint=0x6a7f74), 3, d=0.4).at(a, 0, z)
    if lod == 0:
        for q in range(8):
            g += bar('step', (foot - 0.02 - q * 0.047, foot - 0.02 - q * 0.047, 2.6 + q * 0.8), (foot + 0.16 - q * 0.047, foot - 0.02 - q * 0.047, 2.6 + q * 0.8), 0.012, LATTICE, 3)
        g += card('danger', 0.42, 0.25, ENAMEL).at(0, -W(3.0) - 0.05, 2.9)
    pads = Geo()
    for ax, ay in corner:
        pads += (box('pad', 0.56, 0.56, 0.5, CONCRETE, 0.04, skip='-z') if lod < 2 else Geo()).at(ax * foot, ay * foot, 0.12)
    if not x:
        return g + pads

    def fell(p):
        z = p[:, 2]
        s = np.clip((z - 1.1) / 1.8, 0, 1)
        bend = np.radians(90) * s * s * (3 - 2 * s)
        run = np.linspace(0, H + 1, 300)
        sr = np.clip((run - 1.1) / 1.8, 0, 1)
        br = np.radians(90) * sr * sr * (3 - 2 * sr)
        cx, cz = np.r_[0, np.cumsum(np.sin(br[:-1]) * np.diff(run))], np.r_[0, np.cumsum(np.cos(br[:-1]) * np.diff(run))]
        flat = np.clip((z - 1.2) / 2.5, 0, 1)
        sag = np.interp(z, run, cz) - flat * (np.interp(z, run, cz) - 0.10 - 0.62 * np.clip(1 - z / knee, 0, 1))
        px = p[:, 0] * (1 - 0.45 * flat)
        twist = 0.35 * np.sin(z * 0.45) * flat
        crush = 1 - 0.55 * np.exp(-((z - 9.5) / 1.6) ** 2)
        up = np.maximum((-px * np.sin(bend) * crush + sag + 0.45 * flat * W(9) * 0.5), 0.03)
        return np.c_[np.interp(z, run, cx) + px * np.cos(bend) + 0.10 * noise(p, 1.3, 1) * flat, p[:, 1] * (1 + 0.12 * flat) + twist + 0.12 * noise(p, 1.5, 5) * flat, np.where(z < 1.1, z, up)]
    return g.map(fell) + pads


BANDS = [paint(0xb8402a, OLD, 0.86), paint(0xd8a62c, OLD, 0.86)]
TIP = paint(0x1c1d1e, OLD, 0.9)


def snowpole(v, lod, x):
    n = pick(lod, 6, 4, 3)
    r = lambda z: 0.046 - 0.006 * z
    part = lambda key, m, a, b, cap=None: tube(key, [(0, 0, a), (0, 0, b)], [r(a), r(b)], m, n, cap, ends='last')

    def stick(lo, hi):
        g, z = Geo(), 0.0
        for key, m, h in ((f'band{v}', BANDS[v], 0.9), ('dark', TIP, 0.4), (f'band{v}', BANDS[v], 0.4), ('dark', TIP, 0.4), (f'band{v}', BANDS[v], 0.4)):
            a, b = max(z, lo), min(z + h, hi)
            if b > a + 0.01:
                g += part(key, m, a, b, RAW if b >= hi - 0.01 and lod < 2 else None)
            z += h
        return g
    if not x:
        g = stick(-0.0, 2.5)
        if lod == 0:
            g += box(f'reflex{v}', 0.055, 0.012, 0.10, BRASS.but(tint=0xc8c4b0, rough=(0.05, 0.15)), skip='+y').at(0, -0.045, 2.02)
        return g.at(R('Y', 1.5 - 4 * v) @ R('X', 2))
    g = snapped(f'band{v}', [(0, 0, 0), (0.02, 0, 0.28)], 0.046, BANDS[v], RAW, n, 0.22)
    return g + lay(stick(0.35, 2.5).at(R('Z', 6) @ R('Y', 89.5))).at(-0.10, 0.03, 0)


KINDS = (Kind('pole', (0.16, 4.0, 0.16), pole, 5, end=1300, topple=True, gap=1.2, lift=5), Kind('pylon', (1.5, 11, 1.5), pylon, 1, end=4500, topple=True, lift=4), Kind('snowpole', (0.05, 1.25, 0.05), snowpole, 2, end=420, topple=True))
if __name__ == '__main__':
    finish('lines', *KINDS)
