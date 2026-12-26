"""Advertising pillar: whole, leaning with its cap knocked askew, shot in half."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *  # noqa: E402,F403
from sl import *  # noqa: E402,F403

BILLS = print_('bills', edge=0, dirt=0.12, streak=0.08, spread=0.02, rough=(0.8, 0.98))
FOOT = STONE.but(tint=0x9a9282, streak=0.5)
CORE = Mat('brick_worn', 1.0, tint=0x7c5a48, keep=0.6, edge=0.3, dirt=0.8, bump=1.3)
RAD, LOW, HIGH = 0.62, 0.40, 2.90


def drum(lod, top=None, core=False):
    """The round body in two halves with one picture. top(angle) = where it is broken off."""
    n, m = pick(lod, 10, 5, 3), pick(lod, 3, 2, 1) if top else 1
    g = Geo()
    if core:
        z = 0.42 if lod == 0 else float(top(np.linspace(0, math.tau, 60)).min()) - 0.02
    for s in (0, 1):
        def at(u, w, r=RAD):
            a = math.pi * (u + s) + 0.4
            z = LOW + (HIGH - LOW) * w
            return r * np.cos(a), r * np.sin(a), z if top is None else np.minimum(z, LOW + (top(a) - LOW) * np.maximum(w, 0.0) ** 0.5)
        g += grid('bills', n, m, at, math.pi * RAD, HIGH - LOW, BILLS, back=False)
        if core and lod < 2:
            t = RAD - 0.13
            g += grid('hollow', n, 1, lambda u, w: (t * np.cos(math.pi * (1 - u + s) + 0.4), t * np.sin(math.pi * (1 - u + s) + 0.4), z + (top(math.pi * (1 - u + s) + 0.4) - z) * w), math.pi * t, 1.4, CORE, back=False)
            g += grid('rim', n, 1, lambda u, w: ((t + 0.13 * (1 - w)) * np.cos(math.pi * (u + s) + 0.4), (t + 0.13 * (1 - w)) * np.sin(math.pi * (u + s) + 0.4), top(math.pi * (u + s) + 0.4)), math.pi * RAD, 0.13, CORE, back=False)
    if core and lod == 2:
        shaped = lambda p: np.c_[p[:, :2], np.where(np.hypot(p[:, 0], p[:, 1]) > 0.3, top(np.arctan2(p[:, 1], p[:, 0])), top(np.linspace(0, math.tau, 60)).mean() - 0.1)]
        g += lathe('fill', [(RAD, z), (0, z)], CORE, 6).at(R('Z', math.degrees(0.4))).map(shaped)
    elif core:
        g += lathe('fill', [(RAD - 0.12, z - 0.02), (0.3, z + 0.10), (0, z + 0.14)], CORE, pick(lod, 9, 6))
    return g


def foot(lod):
    p = [(RAD + 0.12, 0), (RAD + 0.12, 0.28), (RAD + 0.07, 0.36), (RAD, 0.42)]
    return lathe('foot', [p, [p[0], p[1], p[3]], [p[0], p[3]]][lod], FOOT, pick(lod, 20, 8, 4))


def cap(lod):
    if lod == 2:
        return lathe('cap', [(RAD + 0.16, HIGH + 0.02), (0, HIGH + 0.60)], ZINC, 5)
    p = [(RAD - 0.02, HIGH - 0.02), (RAD + 0.05, HIGH + 0.02), (RAD + 0.16, HIGH + 0.10), (RAD + 0.17, HIGH + 0.18), (RAD + 0.02, HIGH + 0.26), (RAD * 0.62, HIGH + 0.42), (0.10, HIGH + 0.50)]
    knob = [(0.05, HIGH + 0.52), (0.075, HIGH + 0.57), (0, HIGH + 0.60)]
    if lod:
        p = [p[0], p[3], p[5]]
        knob = [(0, HIGH + 0.58)]
    return lathe('cap', p + knob, ZINC, pick(lod, 20, 7))


def rubble(lod, seed, n, reach=1.0):
    g = Geo()
    for i in range(pick(lod, n, n // 5, 0)):
        s = 0.10 + 0.20 * rnd(i, seed, 1) ** 2
        a, r = math.tau * rnd(i, seed, 2), 0.7 + reach * rnd(i, seed, 3)
        g += chunk('lump', s * 1.5, s, s * 0.8, CORE if i % 3 else FOOT, i, n=pick(lod, 8, 6)).at(T(r * math.cos(a), r * math.sin(a), s * 0.3) @ R('Z', 360 * rnd(i, 4)))
    return g


def jag(seed, mid, high):
    return lambda a: mid + high * np.sin(a + seed) + 0.10 * np.sin(5 * a + seed * 2) + 0.06 * np.sin(11 * a + seed)


def adpillar(v, lod, x):
    if x:
        g = foot(lod) + drum(lod, jag(v, 0.80, 0.16), core=True) + rubble(lod, v, 13, 0.9)
        piece = Geo([p for p in grid('bills', pick(lod, 5, 3, 1), 1, lambda u, w: (RAD * np.cos(math.pi * u * 0.7), RAD * np.sin(math.pi * u * 0.7), 1.3 * w + 0.10 * np.sin(u * 14) * w), math.pi * RAD * 0.7, 1.3, BILLS, gap=0.05).p])
        g += lay(piece.at(R('Z', 40 + 70 * v) @ R('X', 82) @ R('Z', -64))).at(T(0.35, -1.35, -0.05) @ R('Z', 50 * v))
        shut = under('capunder', RAD - 0.02, HIGH - 0.02, ZINC, 7) if lod < 2 else under('capunder', RAD + 0.16, HIGH + 0.02, ZINC, 5)
        return g + lay((cap(max(lod, 1)) + shut).at(R('Z', 30) @ R('X', 158) @ T(0, 0, -HIGH))).at(1.35, 0.75, -0.04)
    if v == 0:
        return foot(lod) + drum(lod) + cap(lod)
    if v == 1:
        lean = R('X', 3.5) @ R('Y', 3)
        crown = lathe('fill', [(RAD, HIGH), (0, HIGH)], CORE, 9) if lod == 0 else Geo()
        return foot(lod) + (drum(lod) + crown + (cap(lod).at(T(0.10, 0.05, 0.03) @ T(0, 0, HIGH) @ R('Y', 9) @ T(0, 0, -HIGH)))).at(lean) + rubble(lod, 4, 6, 0.3)
    return foot(lod) + drum(lod, jag(0.6, 1.75, 0.42), core=True) + rubble(lod, 7, 12, 0.5)


KINDS = (Kind('adpillar', (0.72, 1.75, 0.72), adpillar, 3, end=700),)
if __name__ == '__main__':
    finish('pillar', *KINDS)
