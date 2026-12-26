"""Helicopters: main rotor of four blades at 292 turns a minute, two of three blades at 290 on one mast, their blade slap, the tail rotor, two small shaft turbines and the cabin under the gearbox."""
import numpy as np
from dsp import *
from engines import bandtone, field, lmix, soften, train
from registry import sound

PASS_HZ, TURNS, BLADES = 292 / 60 * 4, 30, 4
N = secs(TURNS * BLADES / PASS_HZ)


def passes(r, late=0.010, loud=0.10):
    """Moments and strengths of all blade passes: every blade has its own, and no turn is quite like the last."""
    k = np.arange(TURNS * BLADES)
    own, track = 1 + loud * r.normal(0, 1, BLADES), late * r.normal(0, 1, BLADES)
    return (k + track[k % BLADES] + r.normal(0, late * 0.6, len(k))) / len(k), own[k % BLADES] * np.exp(r.normal(0, 0.10, len(k)))


def beat(times, amps, rise, fall, n=N):
    """Loudness of the air each blade tears along, periodic and with a mean of one."""
    t = np.arange(secs(0.2)) / SR
    g = cconv(train(n, times, amps), np.exp(-t / fall) * (1 - np.exp(-t / rise)))
    return g / g.mean()


@sound(loop=True, rate=80)
def rotor_main():
    """The heavy beat: a pressure step for every blade and the air that swishes behind it."""
    r = rng('rm')
    times, amps = passes(r)
    t = np.arange(secs(0.06)) / SR - 0.024
    step = -np.exp(-(t / 0.0042) ** 2) + 0.50 * np.exp(-((t - 0.0105) / 0.0065) ** 2) + 0.22 * np.exp(-((t + 0.0125) / 0.006) ** 2)
    push = cconv(train(N, times, amps), step - step.mean())
    low = ceq(push, [(16, -4), (30, 0), (90, 1), (220, -2), (600, -12), (1600, -34)])
    gate = beat(times, amps, 0.006, 0.017)
    swish = noise(N, r, [(70, -14), (180, -3), (420, 0), (900, -1), (1900, -5), (4200, -13), (9000, -27)]) * gate ** 1.15
    air = noise(N, r, [(60, -10), (200, 0), (700, -3), (2400, -11), (8000, -28)]) * np.exp(0.15 * wander(N, r, 0.4, 4))
    return [soften(lmix((low, 0), (swish, 3), (air, -12)), 0.45)]


@sound(loop=True, rate=80)
def rotor_slap():
    """Blades that cut the vortex of the one before: hard cracks, never two alike."""
    r = rng('rs')
    times, amps = passes(r, 0.016, 0.14)
    amps = amps * np.exp(0.55 * np.interp(times, np.arange(N) / N, wander(N, r, 0.5, 5)))
    t = np.arange(secs(0.02)) / SR - 0.004
    crack = lambda w: -(t / w) * np.exp(0.5 - 0.5 * (t / w) ** 2)
    hits = cconv(train(N, times, amps), crack(0.00055) + 0.8 * crack(0.0013)) + 0.45 * cconv(train(N, times + r.uniform(0.0035, 0.005) * SR / N, amps * r.uniform(0.3, 1, len(amps))), crack(0.0008))
    tail = noise(N, r, [(150, -8), (400, 0), (1100, 1), (2600, -5), (7000, -20)]) * beat(times, amps, 0.001, 0.0065) ** 1.3
    return [soften(lmix((ceq(hits, [(40, -12), (110, -1), (300, 0), (1200, 1), (3000, -4), (8000, -18)]), 0), (tail, -4)), 0.6)]


@sound(loop=True, rate=64)
def rotor_tail():
    """Two pairs of blades 55 degrees apart: a rough buzz an octave under the four-blade note."""
    r = rng('rt')
    turn = round(1411 / 60 * N / SR)
    t, out = np.arange(N) / N, 0
    slow = 0.10 * wander(N, r, 0.5, 6)
    for h in range(1, 23):
        w = abs(1 + np.exp(2j * np.pi * 2 * h * 55 / 360))
        out = out + w * 0.88 ** h * np.sin(2 * np.pi * 2 * h * turn * t + h * slow + r.uniform(0, 6.28))
    chop = noise(N, r, [(120, -12), (420, -1), (1100, 0), (2800, -6), (8000, -22)]) * (1 + 0.55 * np.sin(2 * np.pi * 2 * turn * t + slow)) ** 1.4
    return [soften(lmix((ceq(out, [(40, -10), (95, -1), (240, 0), (700, -3), (2000, -14)]), 0), (chop, -3)), 0.5)]


@sound(loop=True, rate=64)
def heli_turbine():
    """Two shaft turbines side by side, a hair apart, through suppressed exhausts."""
    n, r = secs(5.0), rng('ht')
    whine = sum(g * bandtone(n, r, f * k, bw) for k in (1, 1.0072) for f, g, bw in ((745, 0.35, 5), (1490, 0.5, 8), (2980, 0.8, 11), (4470, 0.5, 16), (5960, 0.35, 24)))
    hiss = noise(n, r, [(80, -9), (250, -3), (700, 0), (1800, 0), (4200, -4), (9000, -12), (15000, -26)]) * np.exp(0.10 * wander(n, r, 1, 10))
    return [lmix((hiss, 0), (whine, -5))]


@sound(loop=True, rate=72)
def heli_cabin():
    """Under the gearbox: gears that sing, the beat through the frame, air along the canopy."""
    r = rng('hc')
    times, amps = passes(r)
    turn = np.arange(N) / N
    gears = sum(g * bandtone(N, r, f, bw) for f, g, bw in ((292, 0.5, 3), (618, 1, 3), (1236, 0.55, 5), (1854, 0.35, 7), (2472, 0.18, 10)))
    gears = gears * (1 + 0.22 * np.sin(2 * np.pi * TURNS * turn))
    body = ceq(cconv(train(N, times, amps), np.diff(np.exp(-(np.linspace(-3, 3, secs(0.05)) ** 2)), prepend=0)), [(16, 0), (40, 0), (120, -4), (400, -18), (1200, -40)])
    room = noise(N, r, [(40, 0), (110, 1), (300, -2), (800, -6), (2200, -11), (6000, -20), (12000, -34)]) * (0.55 + 0.45 * beat(times, amps, 0.010, 0.022))
    real = np.resize(field('593024', 34.6, 6.2, 1.0, tones=(1700, 3400, 6500), width=0.12), N)
    fade = np.minimum(1, np.minimum(np.arange(N), N - 1 - np.arange(N)) / secs(0.4))
    return [soften(lmix((body, 0), (room, 1), (gears, -12), (ceq(real, [(30, -6), (200, 0), (1500, -3), (6000, -14)]) * np.sqrt(fade), -8)), 0.4)]


TWIN_N = secs(30 * 60 / 290)


def twin(r, late, loud):
    """Moments and strengths of two rotors of three blades that turn against each other: the second one drifts in and out of the gaps of the first."""
    k = np.arange(90)
    out = []
    for lag, gain in ((0, 1), (0.36, 0.82)):
        own, track = 1 + loud * r.normal(0, 1, 3), late * r.normal(0, 1, 3)
        drift = lag + (0.13 * np.sin(2 * np.pi * (k / 90 + 0.2)) + 0.05 * np.sin(4 * np.pi * k / 90) if lag else 0)
        out.append((((k + drift + track[k % 3] + r.normal(0, late * 0.6, 90)) / 90) % 1, gain * own[k % 3] * np.exp(r.normal(0, 0.10, 90))))
    order = np.argsort(np.concatenate([t for t, _ in out]))
    return np.concatenate([t for t, _ in out])[order], np.concatenate([a for _, a in out])[order]


@sound(loop=True, rate=80)
def twin_main():
    """Two rotors on one mast: an uneven double beat, denser and higher than that of a single rotor."""
    r = rng('tm')
    n = TWIN_N
    times, amps = twin(r, 0.012, 0.10)
    t = np.arange(secs(0.06)) / SR - 0.024
    step = -np.exp(-(t / 0.0038) ** 2) + 0.55 * np.exp(-((t - 0.0095) / 0.0060) ** 2) + 0.24 * np.exp(-((t + 0.0115) / 0.0055) ** 2)
    low = ceq(cconv(train(n, times, amps), step - step.mean()), [(16, -6), (30, 0), (90, 2), (220, -1), (600, -11), (1600, -32)])
    gate = beat(times, amps, 0.005, 0.014, n)
    swish = noise(n, r, [(70, -14), (180, -4), (420, 0), (900, 1), (1900, -3), (4200, -11), (9000, -26)]) * gate ** 1.2
    air = noise(n, r, [(60, -10), (200, 0), (700, -3), (2400, -11), (8000, -28)]) * np.exp(0.15 * wander(n, r, 0.4, 4))
    return [soften(lmix((low, 0), (swish, 4), (air, -12)), 0.45)]


@sound(loop=True, rate=80)
def twin_slap():
    """The lower blades cut the wake of the upper ones all the time: short dry cracks in pairs."""
    r = rng('ts')
    n = TWIN_N
    times, amps = twin(r, 0.018, 0.16)
    amps = amps * np.exp(0.5 * np.interp(times, np.arange(n) / n, wander(n, r, 0.5, 5)))
    t = np.arange(secs(0.02)) / SR - 0.004
    crack = lambda w: -(t / w) * np.exp(0.5 - 0.5 * (t / w) ** 2)
    hits = cconv(train(n, times, amps), crack(0.00045) + 0.7 * crack(0.0011))
    tail = noise(n, r, [(150, -9), (400, -1), (1100, 1), (2600, -3), (7000, -18)]) * beat(times, amps, 0.001, 0.0055, n) ** 1.3
    return [soften(lmix((ceq(hits, [(40, -14), (110, -3), (300, 0), (1200, 1), (3000, -3), (8000, -17)]), 0), (tail, -4)), 0.6)]
