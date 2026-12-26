"""The propeller sled: a five-cylinder radial with a two-blade airscrew on its shaft, and wooden skis."""
import numpy as np
from dsp import *
from engines import balanced, lmix, piston, soften
from registry import sound
from takes import even, ring


def screw(name, n, rpm, blades=2):
    r = rng(name)
    t = np.arange(n) / SR
    f = max(1, round(rpm / 60 * blades * n / SR))
    ph = 2 * np.pi * f * t * SR / n + 0.1 * wander(n, r, 0.5, 5)
    slap = sum(np.sin(h * ph + r.uniform(0, 6.28)) * 0.78 ** h for h in range(1, 20))
    chop = noise(n, r, [(70, -12), (220, -2), (700, 0), (2200, -5), (6000, -16), (12000, -30)]) * (1 + 0.85 * np.sin(ph)) ** 1.5
    return slap, chop


@sound(loop=True, rate=72)
def prop_m11_low():
    n = secs(6.0)
    real = even(ring('en_sherman', 6.0, 0.9, None, 100.0, 0.8, 32), 0.5)
    x = piston('m11l', n, 800, 5, pipe=0.5, width=1.1, spread=0.3, jitter=0.1, knock=-15, chuff=-2, valve=-12, fan=-18, muffle=3400)
    slap, chop = screw('m11ls', n, 800)
    return [soften(lmix((balanced(x, real, 0.3), 0), (slap, -11), (chop, -9), (real, -13)), 0.45)]


@sound(loop=True, rate=72)
def prop_m11_high():
    n = secs(5.0)
    real = even(ring('ai_109', 5.0, 0.9, None, 235.2, 0.7, 34), 0.5)
    x = piston('m11h', n, 1600, 5, pipe=0.5, width=0.8, spread=0.22, jitter=0.05, knock=-13, chuff=-2, valve=-15, fan=-12, muffle=4200)
    slap, chop = screw('m11hs', n, 1600)
    return [ceq(soften(lmix((balanced(x, real, 0.35), 0), (slap, -4), (chop, -3), (real, -7)), 0.5), [(40, -3), (90, 0), (900, 1), (3500, -2), (9000, -8)])]


@sound(loop=True, rate=64)
def ski_snow():
    n = secs(5.0)
    r = rng('sks')
    hiss = noise(n, r, [(120, -26), (400, -14), (1100, -5), (2600, 0), (5200, -1), (9000, -7), (15000, -20)]) * np.exp(0.3 * wander(n, r, 1.5, 14))
    grain = noise(n, r, [(700, -14), (2200, 0), (6000, -3), (12000, -16)]) * np.maximum(wander(n, r, 25, 90), 0) ** 2
    board = noise(n, r, [(45, -8), (95, 0), (210, -1), (420, -8), (900, -24)]) * np.exp(0.45 * wander(n, r, 3, 16))
    return [lmix((hiss, 0), (grain, -7), (board, -5))]


@sound(loop=True, rate=64)
def ski_ice():
    n = secs(5.0)
    r = rng('ski')
    scrape = even(ring('me_scrlong', 5.0, 1.0, None, 12.0, 0.8, 300), 0.5)
    edge = noise(n, r, [(300, -20), (900, -6), (1900, 0), (3400, -2), (6500, -8), (12000, -24)]) * np.exp(0.5 * wander(n, r, 6, 30))
    t = (np.arange(90) + r.uniform(0, 0.8, 90)) / 90
    clack = np.zeros(n)
    np.add.at(clack, (t * n).astype(int) % n, np.exp(r.normal(0, 0.6, 90)))
    clack = cconv(clack, modal(secs(0.09), r, 240, 10, 1.1, 0.05, 0.6, -2, 5000, 2200))
    return [lmix((edge, 0), (scrape, -9), (clack, -8))]
