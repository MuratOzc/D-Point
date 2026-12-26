"""Bathing cabin, parasol with deck chairs, rowing boat."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from market import CLOTH  # noqa: E402
from sl import *  # noqa: E402,F403

WHITE = 0xe6e0d0
COLORS = (0x9c3a30, 0x35607e, 0x3f6d58, 0xc08a34)
LAP = OLD.but(paint=WHITE, cover=0.80, gloss=0.6, streak=0.35, foot=0.15, foot_c=0xb09a72, relief=tiles('u', 0.258, 0.004, 0.006))
FELT = Mat('concrete', 0.9, tint=0x6f6c62, keep=0.1, edge=0.3, dirt=0.6, streak=0.5, rough=(0.8, 0.98), relief=tiles('u', 0.50, 0.006, 0.006))


def striped(c):
    """Boards painted in turns."""
    return OLD.but(paint=c, cover=0.82, gloss=0.6, streak=0.35, foot=0.15, foot_c=0xb09a72, relief=tiles('u', 0.258, 0.004, 0.006))


FAR = [LAP.but(paint=None, tint=WHITE, stripe=(c, 0.257, 0), relief=None) for c in COLORS]


def cabin(v, lod, x):
    hx, hz, H, wall = 0.90, 0.94, 2.44, 1.90
    A, B = striped(COLORS[v]), LAP
    g = Geo()
    n = pick(lod, 7, 7, 1)

    def side(key, w, h, cut=lambda a: 0.0, tone=0):
        """Wall of boards in two colours, foot at z = 0, front towards -Y."""
        s = Geo()
        if lod == 2:
            return grid(f'far{key}{v}', 2, 1, lambda a, b: ((a - 0.5) * w, 0 * a, b * (h - np.vectorize(cut)((a - 0.5) * w))), w, h, FAR[v], back=x, d=0.3)
        for i in range(n):
            a0, a1 = -w / 2 + w * i / n, -w / 2 + w * (i + 1) / n
            m = A if (i + tone) % 2 else B
            f = lambda a, b, a0=a0, a1=a1, i=i: (a0 + (a1 - a0) * a, 0.006 * (i % 2) + 0 * a, b * (h - cut(a0 + (a1 - a0) * a)))
            s += grid(f'board{key}{"ab"[(i + tone) % 2]}{v if (i + tone) % 2 else ""}', 1, 1, f, w / n, 2.4, m, back=x)
        return s
    floor = box('floor', 1.95, 2.05, 0.12, OLD.but(foot=0.1, foot_c=0xb09a72), pick(lod, 0.012, 0), skip='-z' if lod else '').at(0, 0, 0.06)
    gable = lambda a: abs(a) * (H - wall) / hx
    front, back = (side('front', 2 * hx, H - 0.10, gable) for _ in range(2))
    flank = lambda: side('flank', 2 * hz, wall - 0.10, tone=1)
    slab = lambda: box('roof', 2.24, 1.13, 0.045, FELT, pick(lod, 0.008, 0), d=0.8, skip='' if lod < 2 else '-z')
    slope = math.degrees(math.atan2(H - wall, hx))
    LW = OLD.but(paint=WHITE, cover=0.8, relief=both(tiles('u', 0.17, 0.004, 0.006), bands('v', [0.22, 1.42], 0.09, 0.012)))
    door = lambda: box(f'door{v}', 0.74, 0.035, 1.68, LW, pick(lod, 0.006, 0) if lod == 0 else 0)
    if not x:
        g += floor + front.at(0, -hz, 0.10) + back.at(T(0, hz, 0.10) @ R('Z', 180)) + flank().at(T(hx, 0, 0.10) @ R('Z', 90)) + flank().at(T(-hx, 0, 0.10) @ R('Z', -90))
        for s in (-1, 1):
            g += slab().at(T(s * 0.49, 0, (H + wall) / 2 + 0.035) @ R('Y', s * slope) @ R('Z', 90))
        if lod == 2:
            return g
        ajar = v == 2
        g += door().at(T(-0.37, -hz - 0.02, 0.96) @ R('Z', -52 if ajar else 0) @ T(0.37, 0, 0))
        if ajar:
            g += box('dark', 0.72, 0.012, 1.66, Mat('stone', 0.5, tint=0x15120f, keep=0, edge=0, dirt=0), skip='+y -z').at(0, -hz - 0.004, 0.95)
        g += box('step', 1.1, 0.34, 0.09, OLD, skip='-z').at(0, -hz - 0.22, 0.045)
        if lod == 0:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    g += box('corner', 0.07, 0.07, wall - 0.08, B.but(relief=None), grain=2, skip='-z +z').at(sx * hx, sy * hz, 0.08 + (wall - 0.08) / 2)
            for s in (-1, 1):
                g += box('barge', 1.12, 0.03, 0.12, B.but(relief=None)).at(T(s * 0.49, -1.115, (H + wall) / 2 + 0.01) @ R('Y', s * slope))
                g += box('hinge', 0.20, 0.012, 0.035, RUST).at(T(-0.27, -hz - 0.045, 0.94 + s * 0.6))
            g += lathe('knob', [(0.02, 0), (0.026, 0.03), (0, 0.045)], BRASS, 6).at(T(0.28, -hz - 0.035, 0.92) @ R('X', 90)) if not ajar else Geo()
            g += grid('towel', 3, 4, lambda a, b: (hx + 0.03 + 0.015 * np.sin(a * 9), (a - 0.5) * 0.5 + 0.2, 0.75 + 0.75 * b), 0.5, 0.75, CLOTH.but(stripe=(COLORS[v], 0.13, 1)), gap=0.012)
            g += torus('ring', 0.24, 0.045, paint(WHITE, CLOTH, 0.95, stripe=None), 12, 5).at(T(-hx - 0.05, 0.1, 1.25) @ R('Y', 90)) if v % 2 == 0 else Geo()
        return g
    g += floor.at(R('Y', 1.5))
    if lod == 2:
        g += front.at(T(0, -1.5, 0.05) @ R('X', 86) @ T(0, 0, -1.1)) + flank().at(T(1.25, 0, 0.10) @ R('Z', 90) @ R('X', -78)) + slab().at(T(-0.2, 0.3, 0.42) @ R('X', 16) @ R('Z', 90))
        return g
    g += front.at(T(-0.05, -1.05, 0.06) @ R('X', 86) @ R('Y', 5)) + back.at(T(0.1, 1.0, 0.08) @ R('Z', 176) @ R('X', 74)) + flank().at(T(1.0, 0.1, 0.09) @ R('Z', 84) @ R('X', 82))
    low = lambda p: np.c_[p[:, :2], np.minimum(p[:, 2], 0.45 + 0.35 * np.sin(p[:, 0] * 2.2 + 1) + 0.12 * np.sin(p[:, 0] * 19))]
    g += flank().map(low).at(T(-hx, 0, 0.10) @ R('Z', -90))
    g += slab().at(T(-0.35, 0.35, 0.55) @ R('Y', 24) @ R('Z', 82)) + slab().at(T(0.75, -0.65, 0.34) @ R('X', -14) @ R('Y', -9) @ R('Z', 60))
    g += door().at(T(-1.35, -1.55, 0.03) @ R('Z', 30) @ R('X', -88))
    for i in range(pick(lod, 9, 3)):
        g += plank(f'lath{i % 2}', 1.3, 0.13, 0.022, [A, B][i % 2].but(relief=None), RAW, snap=0.2 + 0.6 * rnd(i, 1), seed=i).at(T(2.6 * (rnd(i, 2) - 0.5), 3.4 * (rnd(i, 3) - 0.5), 0.03 + 0.03 * (i % 3)) @ R('Z', 360 * rnd(i, 4)) @ R('Y', 5 * (rnd(i, 5) - 0.5)))
    return g


def parasol(v, lod, x):
    n, r, H = pick(lod, 10, 10, 6), 1.12, 2.4
    cloth = [CLOTH.but(tint=COLORS[v]), CLOTH]
    g = Geo()

    def shade(tilt=0.0, crush=0.0):
        s = Geo()
        for i in range(n):
            a0, a1 = math.tau * i / n, math.tau * (i + 1) / n

            def f(u, w):
                w0 = np.clip(w / 0.86, 0, 1)
                q = a0 + (a1 - a0) * u
                sag = 1 - 0.045 * np.sin(u * math.pi) * w0
                z = H - 0.42 * w0 ** 1.35 - np.where(w > 0.9, 0.13, 0.0) + crush * np.sin(3 * q) * w0 ** 2
                return r * w0 * sag * np.cos(q), r * w0 * sag * np.sin(q), z
            rows = pick(lod, 3, 2, 1)
            ws = {3: [0, 0.45, 0.86, 1.0], 2: [0, 0.86, 1.0], 1: [0, 0.86]}[rows]
            key = f'gore{v}' if i % 2 == 0 else 'gorew'
            s += grid(key, pick(lod, 2, 1, 1), rows, lambda u, w: f(u, np.interp(1 - w, np.linspace(0, 1, rows + 1), ws)), 0.72, 1.34, cloth[i % 2], gap=0.008)
        if lod == 0:
            s += lathe('finial', [(0.03, 0), (0.035, 0.03), (0, 0.09)], OAK, 6).at(0, 0, H - 0.005)
        return s
    stick = lambda a, b, key='stick': bar(key, a, b, 0.024, OAK, pick(lod, 6, 4, 3))

    def chair(m):
        """Deck chair, 1 m long, sitting towards -Y."""
        c = Geo()
        sl = lambda u, w: ((u - 0.5) * 0.50, np.interp(w, [0, 0.15, 0.45, 1], [-0.50, -0.36, 0.05, 0.62]), np.interp(w, [0, 0.15, 0.45, 1], [0.40, 0.30, 0.20, 0.92]) + 0 * u)
        c += grid(f'sling{m}', 1, pick(lod, 5, 3), sl, 0.50, 1.35, CLOTH.but(stripe=(COLORS[(v + m) % 4], 0.125, 0)), gap=0.008)
        if lod == 0:
            for s in (-1, 1):
                c += bar('leg', (s * 0.29, -0.52, 0.42), (s * 0.29, 0.52, 0.02), 0.018, OAK, 4, turn=0.5) + bar('leg', (s * 0.26, 0.64, 0.95), (s * 0.26, -0.36, 0.02), 0.018, OAK, 4, turn=0.5)
            c += bar('rung', (-0.29, 0.52, 0.03), (0.29, 0.52, 0.03), 0.014, OAK, 3) + bar('rung', (-0.29, -0.52, 0.41), (0.29, -0.52, 0.41), 0.014, OAK, 3)
        return c
    if not x:
        g += (stick((0, 0, -0.1), (0, 0, H)) + shade()).at(R('X', 4) @ R('Y', 5))
        if lod < 2:
            for i, s in enumerate((-1, 1)):
                g += chair(i).at(T(s * 0.62, -0.35, 0) @ R('Z', s * -14 + v * 5))
        if lod == 0:
            g += grid('beachtowel', 3, 4, lambda u, w: ((u - 0.5) * 0.7, (w - 0.5) * 1.3, 0.012 + 0.012 * np.sin(u * 12 + w * 5)), 0.7, 1.3, CLOTH.but(stripe=(COLORS[(v + 2) % 4], 0.22, 1)), back=False).at(T(0.0, -1.25, 0) @ R('Z', 20))
        return g
    g += lay(shade(crush=0.16).map(lambda p: np.c_[p[:, :2], H + (p[:, 2] - H) * (0.55 + 0.45 * np.sin(p[:, 0] * 3 + 1) ** 2)]).at(R('X', 163))).at(0.45, 0.25, 0)
    g += stick((-0.9, -0.5, 0.03), (0.4, 0.2, 0.05), 'stickx') + snapped('stick', [(-0.35, 0.1, 0), (-0.30, 0.1, 0.42)], 0.024, OAK, RAW, pick(lod, 6, 4, 3), 0.15)
    if lod < 2:
        g += lay(chair(0).map(lambda p: p * (1, 1, 0.25)).at(R('X', 6))).at(T(-0.8, -0.55, 0) @ R('Z', 40)) + lay(chair(1).at(R('Y', 88))).at(T(0.85, -0.75, 0) @ R('Z', -20))
    return g


HULL = [OLD.but(paint=c, cover=0.78, gloss=0.55, streak=0.35, foot=0.10, foot_c=0x5a6250, relief=tiles('v', 0.155, 0.004, 0.008)) for c in (WHITE, 0x3f6478)]
INSIDE = OLD.but(tint=0x8d7a60, relief=both(tiles('v', 0.155, 0.003, 0.004), ribs('u', 0.42, 0.012, 0.0, 9.0, 0.25)))
RUB = [OAK, OAK.but(tint=0x7a5a3c)]


def boat(v, lod, x):
    L, D, B = 2.3, 0.80, 0.75
    nu, nv = pick(lod, 20, 10, 5), pick(lod, 10, 6, 4)

    def skin(shrink):
        def f(u, w):
            t = u * 2 - 1
            stern = t < 0
            wide = np.where(stern, 1 - 0.32 * abs(t) ** 2.4, 1 - abs(t) ** 2.5) * B
            deep = np.where(stern, 0.07 * abs(t) ** 2.2, 0.36 * np.clip(t, 0, 1) ** 4)
            sheer = D * 0.84 + 0.16 * D * np.abs(t) ** 2 * np.where(stern, 0.55, 1.35)
            q = (w - 0.5) * math.pi
            y = np.sign(np.sin(q)) * abs(np.sin(q)) ** 0.62 * wide
            z = deep + (sheer - deep) * (1 - np.cos(q) ** 0.72)
            return t * L + 0.10 * np.clip(t, 0, 1) ** 3 * (z / D), y * (1 - shrink), z * (1 - shrink * 0.5) + shrink * 0.6
        return f
    hull = lambda: grid(f'hull{v}', nu, nv, lambda u, w: skin(0)(1 - u, w), 2 * L, 2.35, HULL[v], back=False) + (grid('inside', nu, nv, skin(0.045), 2 * L, 2.35, INSIDE, back=False, d=0.8))
    g = hull()
    P = lambda u, w, sh=0.0: np.array([float(np.asarray(c)) for c in skin(sh)(np.array(u, float), np.array(w, float))])

    def fit():
        h = Geo()
        stern = [P(0, w)[1:] for w in np.linspace(0, 1, nv + 1)]
        h += prism(f'transom{v}', [(a, b) for a, b in stern], 0.05, HULL[v].but(relief=None)).at(T(-L - 0.025, 0, 0) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        for u, w in ((0.13, 0.30), (0.42, 0.24), (0.68, 0.22)):
            p = P(u, 0.93, 0.045)
            h += box('thwart', w, 2 * abs(p[1]) + 0.02, 0.035, OAK, pick(lod, 0.006, 0), grain=1).at(p[0], 0, 0.50)
        if lod == 2:
            return h
        for w, s in ((0.0, -1), (1.0, 1)):
            h += tube('gunwale', [P(u, w) + (0, s * 0.012, 0.005) for u in np.linspace(0, 1, pick(lod, 13, 7))], 0.034, RUB[v], pick(lod, 5, 4), RAW, flat=0.8, up=(0, 0, 1))
        if lod == 0:
            h += tube('stem', [P(1, 0.5) + (0.0, 0, -0.02), P(0.985, 0.25) * (1, 0, 1) + (0.035, 0, 0), P(1, 0.0) * (1, 0, 1) + (0.04, 0, 0.06)], 0.035, RUB[v], 5, RAW)
            for u in (0.30, 0.56):
                p = P(u, 0.88, 0.045)
                for s in (-1, 1):
                    h += tube('frame', [(p[0], s * abs(P(u, w, 0.05)[1]), P(u, w, 0.05)[2]) for w in (0.52, 0.75, 0.88, 0.98)], 0.018, OAK, 4)
            for s in (-1, 1):
                q = P(0.50, 1.0)
                h += lathe('lock', [(0.035, 0), (0.03, 0.05), (0.045, 0.09), (0, 0.06)], RUST, 6).at(q[0], s * abs(q[1]), q[2] + 0.02)
            h += tube('painter', [P(0.99, 0.5) * (1, 0, 0) + (-0.10, 0, 0.72), (1.75, 0.10, 0.52), (1.62, -0.05, 0.40), (1.52, 0.12, 0.30), (1.70, 0.15, 0.27), (1.62, -0.02, 0.27)], 0.014, ROPE, 4)
            h += lathe('bailer', [(0.09, 0), (0.12, 0.16), (0.11, 0.16), (0, 0.02)], ZINC, 8).at(-1.05, 0.18, 0.13)
        return h

    def oar():
        o = tube('oar', [(0, 0, 0), (0.22, 0, 0), (0.24, 0, 0), (1.75, 0, 0)], [0.016, 0.018, 0.026, 0.020], OAK, pick(lod, 6, 4), OAK, tol=pick(lod, 0, 0.02))
        return o + box('blade', 0.62, 0.15, 0.018, OAK.but(paint=[0x9c3a30, WHITE][v], cover=0.8), pick(lod, 0.006, 0)).at(2.02, 0, 0)
    if not x:
        g += fit()
        if lod < 2:
            for s in (-1, 1):
                g += oar().at(T(-1.35, s * 0.20, 0.545) @ R('Z', s * -2.5) @ R('Y', -1.5))
        return g.at(R('X', 4 * (1 - 2 * v)))
    crack = lambda s: lambda p: np.c_[p[:, 0], p[:, 1] * (1.18 + 0.25 * (p[:, 2] / D)), np.minimum(p[:, 2], 0.40 + 0.20 * np.sin(p[:, 0] * 2.6 + s) + 0.10 * np.sin(p[:, 0] * 11)) * 0.72]
    halves = Geo()
    f0, f1 = skin(0), skin(0.045)
    for lo, hi, a in ((0.0, 0.47, T(-0.25, 0.10, 0.02) @ R('Z', 7) @ R('Y', 3)), (0.53, 1.0, T(0.30, -0.12, 0.05) @ R('Z', -11) @ R('Y', -5))):
        m = max(2, nu // 2)
        jag = lambda u, w, lo=lo, hi=hi: np.clip(lo + (hi - lo) * u + 0.05 * np.sin(w * 31) * (u if lo == 0 else 1 - u), 0, 1)
        halves += (grid(f'hull{v}', m, nv, lambda u, w: f0(jag(1 - u, w), w), L, 2.35, HULL[v], back=False) + grid('inside', m, nv, lambda u, w: f1(jag(u, w), w), L, 2.35, INSIDE, back=False, d=0.8)).map(crack(lo * 5)).at(a)
    g = halves
    if lod < 2:
        for i in range(pick(lod, 12, 5)):
            g += plank(f'strake{i % 3}', 1.5, 0.14, 0.022, HULL[v].but(relief=None) if i % 3 else OAK, RAW, snap=0.2 + 0.7 * rnd(i, 1), seed=i).at(T(3.8 * (rnd(i, 2) - 0.5) - 0.5, 2.2 * (rnd(i, 3) - 0.5), 0.03 + 0.04 * (i % 4)) @ R('Z', 90 * (rnd(i, 4) - 0.5)) @ R('Y', 6 * (rnd(i, 5) - 0.5)))
        g += box('thwart', 0.24, 1.3, 0.035, OAK, grain=1).at(T(0.2, 0.75, 0.06) @ R('Z', 60)) + oar().at(T(-1.2, -1.15, 0.04) @ R('Z', 12))
    return g


KINDS = (Kind('cabin', (1.0, 1.25, 1.1), cabin, 4, end=900, gap=0.8), Kind('parasol', (1.0, 1.2, 1.0), parasol, 4, end=500, gap=0.8), Kind('boat', (2.3, 0.42, 0.75), boat, 2, end=600, gap=0.8, lift=22))
if __name__ == '__main__':
    finish('beach', *KINDS)
