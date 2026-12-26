"""Kill praise: a drum, a brass section and a weight dropped on steel, one step higher for every kill in a chain."""
import numpy as np
from dsp import *
from hits import clunk
from registry import finish, sound

LEAD = 0.09


def hall(r, length, dark=1.0):
    n = secs(length)
    t = np.arange(n) / SR
    d = burst(n, r, (-3, 0, 0, 0, -1, -3, -7, -14, -26, None), tuple(length * k for k in (1.0, 1.0, 1.0, .95, .85, .7, .5, .32, .2, .1)), 0.012, 0.15)
    d *= 1 - 0.6 * np.exp(-t / 0.03)
    return lp(d, 5200 * dark) / np.sqrt(np.sum(d ** 2))


def brass(f, d, r, bright, players=4):
    """Harmonics open with the breath: the brighter ones speak later and die first."""
    n = secs(d)
    t = np.arange(n) / SR
    env = (1 - np.exp(-t / 0.016)) * np.exp(-t / (d * 0.34)) * np.clip((d - t) / 0.08, 0, 1)
    out = np.zeros(n)
    for _ in range(players):
        drift = 1 + r.normal(0, 0.0022) + 0.0011 * wander(n, r, 3, 7) - 0.012 * np.exp(-t / 0.014)
        ph = 2 * np.pi * np.cumsum(f * drift) / SR
        late = secs(r.uniform(0, 0.009))
        y = np.zeros(n)
        for h in range(1, int(min(26, 6500 / f)) + 1):
            hf = f * h
            body = 1 / (1 + (hf / (1100 + 1100 * bright)) ** 2) + 0.35 * np.exp(-0.5 * ((hf - 520) / 190) ** 2)
            y += np.sin(h * ph + r.uniform(0, 6.28)) * body * env ** (1 + 0.085 * (h - 1)) / h ** 0.35
        out[late:] += y[: n - late]
    return out / peak(out)


def drum(r, size=1.0):
    """Big skin drum struck with a wrapped beater."""
    n = secs(1.5)
    skin = thump(n, 128 / size, 54 / size, 0.035, 0.85 * size, 0.0012) + 0.45 * thump(n, 205 / size, 93 / size, 0.02, 0.4 * size, 0.001)
    slap = burst(n, r, (None, None, 0, 1, 0, -4, -9, -16, None, None), (1, 1, .16, .12, .08, .05, .03, .02, 1, 1), 0.0006, 0.2)
    return skin / peak(skin) + 0.3 * slap / peak(slap)


def choir(f, d, r):
    n = secs(d)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for _ in range(5):
        ph = 2 * np.pi * np.cumsum(f * (1 + r.normal(0, 0.004) + 0.004 * wander(n, r, 4, 6.5))) / SR
        for h in range(1, int(4200 / f) + 1):
            hf = f * h
            g = np.exp(-0.5 * ((hf - 640) / 150) ** 2) + 0.55 * np.exp(-0.5 * ((hf - 1080) / 170) ** 2) + 0.14 * np.exp(-0.5 * ((hf - 2600) / 320) ** 2) + 0.12
            y += np.sin(h * ph + r.uniform(0, 6.28)) * g / h ** 0.5
    return y / peak(y) * (1 - np.exp(-t / 0.09)) * np.exp(-t / (d * 0.4)) * np.clip((d - t) / 0.3, 0, 1)


def cymbal(d, r):
    n = secs(d)
    t = np.arange(n) / SR
    y = burst(n, r, (None, None, None, None, -14, -7, -2, 0, -3, -10), (1, 1, 1, 1, .5 * d, .7 * d, .8 * d, .7 * d, .5 * d, .3 * d), 0.004, 0.2)
    return lp(y, 9000) / peak(y) * (1 - 0.5 * np.exp(-t / 0.05))


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


STEPS = (
    ((38, 45, 50), 1.0, 0.25, None),
    ((41, 48, 53, 57), 1.2, 0.4, None),
    ((43, 50, 55, 58), 1.1, 0.5, ((43, 50, 58, 62), 0.30)),
    ((45, 52, 57, 60), 1.2, 0.6, ((45, 52, 60, 64), 0.28)),
    ((46, 53, 58, 62), 1.4, 0.7, ((48, 55, 60, 64, 67), 0.28)),
    ((38, 45, 50, 57, 62), 2.0, 0.85, ((38, 50, 57, 62, 66, 69), 0.30)),
)


def praise(level):
    chord, ring, bright, answer = STEPS[level - 1]
    r = rng(f'praise{level}')
    n = secs(ring + 1.9)
    y = np.zeros(n)

    def stab(at, notes, d, g):
        for i, m in enumerate(notes):
            place(y, brass(hz(m), d, r, bright), at + 0.004 * i, g * (0.5 if m < 43 else 0.42) / len(notes) ** 0.35)

    breath = bp(r.standard_normal(secs(LEAD + 0.03)), 260, 1500) * np.linspace(0, 1, secs(LEAD + 0.03)) ** 2.5
    place(y, breath / peak(breath), 0, 0.1 + 0.02 * level)
    place(y, drum(r, 1 + 0.04 * level), LEAD, 0.6 + 0.03 * level)
    steel = clunk(r, 176, 0.2, 0.6, 1700, 3)
    place(y, steel / peak(steel), LEAD, 0.42)
    stab(LEAD, chord, ring, 1.35)
    if answer:
        notes, gap = answer
        place(y, drum(r, 1.0), LEAD + gap / 2, 0.32)
        place(y, drum(r, 1.15 + 0.05 * level), LEAD + gap, 0.68)
        stab(LEAD + gap, notes, ring + 0.3, 1.7)
    if level >= 4:
        place(y, thump(secs(1.6), 74, 33, 0.35, 1.5, 0.01), LEAD + answer[1], 0.34)
    if level >= 5:
        place(y, cymbal(1.8, r), LEAD + answer[1], 0.09 + 0.04 * (level - 5))
    if level >= 6:
        for m in answer[0][1:]:
            place(y, choir(hz(m), ring + 0.9, r), LEAD + answer[1], 0.2)
    room = np.stack([hall(rng(f'hall{level}{c}'), 1.1 + 0.12 * level) for c in range(2)], 1)
    dry = drive(hp(y, 30), 1.35)
    ch = [eq(dry + wet(dry, room[:, c], -9 + 0.5 * level), [(40, 0), (90, 1), (300, 0), (1000, -0.5), (2600, -3), (6000, -7), (12000, -14)]) for c in range(2)]
    top = max(peak(c) for c in ch)
    m = min(len(finish(c, 2.5, 0.5, -52)) for c in ch)
    return [np.stack([limit(fade_out(c[:m] / top * db(2.5), 0.5)) for c in ch], 1)]


@sound(rate=80, stereo=True)
def praise_1():
    return praise(1)


@sound(rate=80, stereo=True)
def praise_2():
    return praise(2)


@sound(rate=80, stereo=True)
def praise_3():
    return praise(3)


@sound(rate=80, stereo=True)
def praise_4():
    return praise(4)


@sound(rate=80, stereo=True)
def praise_5():
    return praise(5)


@sound(rate=80, stereo=True)
def praise_6():
    return praise(6)
