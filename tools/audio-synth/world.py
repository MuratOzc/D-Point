"""Ambience, fire, cockpit tones, siren and interface."""
import numpy as np
from dsp import *
from engines import bandtone, field, lmix, soften, train
from guns import cannon_far, mg_far
from hits import boom_far, clunk
from registry import finish, mix, sound
from sources import rec


def stereo(f):
    return [np.stack([f(0), f(1)], 1)]


def level(x, k):
    """Evens out a recorded loop, so that its one big moment does not come round every time. k = 1 is flat."""
    w = secs(1.2)
    e = np.sqrt(np.maximum(fftconvolve(np.concatenate([x[-w:], x, x[:w]]) ** 2, np.hanning(w) / np.hanning(w).sum(), 'same')[w:-w], 0))
    return x * (rms(x) / np.maximum(e, 0.05 * rms(x))) ** k


@sound(loop=True, stereo=True, rate=64)
def amb_wind():
    n = secs(14.0)

    def ch(c):
        r = rng(f'aw{c}')
        swell = rng('awc')
        g = np.exp(0.35 * wander(n, swell, 0.07, 0.4) + 0.15 * wander(n, r, 0.4, 2))
        low = noise(n, r, [(40, -6), (110, 0), (300, -2), (800, -9), (2500, -22), (8000, -40)])
        grass = noise(n, r, [(500, -20), (1600, -5), (3500, 0), (7500, -5), (14000, -18)])
        return lmix((low * g, 0), (grass * g ** 1.7, -9))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=72)
def amb_birds():
    """Recorded birdsong; the ground rumble is filtered out, the two channels are different moments."""
    n = secs(15.0)

    def ch(c):
        x = hp(rec('birds', (2.0, 16.6)[c], (18.6, 33.2)[c]), 1500, 4)
        x = level(loopify(x, n, secs(1.5)), 0.5)
        y = np.roll(level(loopify(hp(rec('garden', (17.0, 29.0)[c], (34.0, 46.0)[c]), 2300, 4), n, secs(1.5)), 0.5), secs(4 + 5 * c))
        z = x / rms(x) + 0.8 * y / rms(y)
        ir = lp(valley_ir(rng(f'bir{c}'), 1.2, 1.0, 0.03), 5200)
        return lp(z, 7500) * 0.7 + cconv(z, ir) * 0.9
    return stereo(ch)


@sound(loop=True, stereo=True, rate=56)
def amb_battle():
    """Fighting beyond the hills."""
    n = secs(24.0)
    far, boom, mg = cannon_far(), boom_far(), mg_far()

    def ch(c):
        r = rng('ab')
        y = np.zeros(n)
        for _ in range(17):
            s = (far, boom)[r.random() < 0.4][r.integers(4)]
            pan = r.uniform(-1, 1) * (1, -1)[c]
            at = int(r.integers(n) + max(0, pan) * 30)
            np.add.at(y, (at + np.arange(len(s))) % n, lp(s, r.uniform(180, 520)) * db(r.uniform(-14, 0) + pan * 3))
        for _ in range(5):
            at, gap, g, pan = r.integers(n), r.uniform(0.09, 0.13), db(r.uniform(-19, -11)), r.uniform(-1, 1) * (1, -1)[c]
            for q in range(r.integers(4, 11)):
                s = lp(mg[r.integers(4)], 700)
                np.add.at(y, (at + secs(q * gap) + np.arange(len(s))) % n, s * g * db(pan * 3))
        bed = noise(n, rng(f'abb{c}'), [(25, -4), (50, 0), (120, -4), (300, -16), (1000, -40)]) * np.exp(0.5 * wander(n, r, 0.1, 1.2))
        return y / rms(y) + bed * 0.4
    return stereo(ch)


@sound(loop=True, stereo=True, rate=80)
def amb_rain():
    n = secs(9.0)

    def ch(c):
        x = hp(rec('rain', (17.5, 48.8)[c], (28.0, 59.8)[c]), 380, 2)
        x = loopify(x, n, secs(1.4))
        r = rng(f'rn{c}')
        drops = np.zeros(n)
        for _ in range(420):
            f = np.exp(r.uniform(np.log(1200), np.log(6500)))
            m = secs(0.012)
            s = np.sin(2 * np.pi * f * np.arange(m) / SR) * np.exp(-np.arange(m) / (0.0016 * SR))
            np.add.at(drops, (r.integers(n) + np.arange(m)) % n, s * np.exp(r.normal(-1, 0.8)))
        sheet = noise(n, r, [(250, -14), (900, -3), (3000, 0), (8000, -3), (15000, -12)])
        return lmix((x, 0), (sheet, -3), (drops, -12))
    return stereo(ch)


@sound(loop=True, rate=64)
def rain_hull():
    """Rain drumming on armour: a car roof in heavy rain, given the weight of thicker plate."""
    n = secs(9.0)
    r = rng('rh')
    roof = loopify(hp(rec('1294', 62.0, 73.0), 70), n, secs(1.6))
    plate = np.zeros(n)
    for _ in range(12):
        c = 60
        plate += cconv(train(n, r.random(c), np.exp(r.normal(0, 0.7, c))), modal(secs(0.12), r, r.uniform(150, 420), 8, 0.8, 0.05, 0.6, -3, 2200, 800))
    return [lmix((ceq(roof, [(90, 3), (300, 1), (900, 0), (2200, -5), (5000, -14), (12000, -26)]), 0), (plate, -5))]


@sound(stereo=True, rate=72)
def ir_valley():
    """Impulse response for the shared outdoor reverb."""
    a, b = valley_ir(rng('irl'), 3.0, 1.0, 0.09), valley_ir(rng('irr'), 3.0, 1.0, 0.1)
    y = np.stack([a, b], 1)
    return [y / np.abs(y).max() * 0.89]



@sound(loop=True, rate=56)
def seeker_growl():
    """Infrared seeker hunting: a low rattling growl."""
    n = secs(2.0)
    r = rng('sg')
    t = np.arange(n) / SR
    f = 148
    saw = sum(np.sin(2 * np.pi * f * h * t + h) / h ** 0.8 for h in range(1, 12))
    y = saw * (0.6 + 0.4 * np.sin(2 * np.pi * 21 * t)) * np.exp(0.25 * wander(n, r, 4, 30)) + 0.5 * noise(n, r, [(150, -6), (500, 0), (1400, -8), (4000, -30)])
    return [ceq(y, [(90, -8), (250, 0), (900, -2), (1800, -12), (5000, -40)])]


@sound(loop=True, rate=56)
def seeker_lock():
    """Same growl pulled tight into a steady warble."""
    n = secs(1.5)
    r = rng('sl')
    t = np.arange(n) / SR
    ph = 2 * np.pi * 616 * t + 0.9 * np.sin(2 * np.pi * 12 * t)
    y = np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.18 * np.sin(3 * ph) + 0.1 * noise(n, r, [(300, -6), (900, 0), (3000, -20)])
    return [ceq(y, [(300, -3), (650, 0), (1500, -6), (4000, -30)])]


@sound(loop=True, rate=56)
def stall_horn():
    """Reed horn, slightly unsteady."""
    n = secs(1.6)
    r = rng('sh')
    t = np.arange(n) / SR
    ph = 2 * np.pi * 390 * t + 0.25 * wander(n, r, 3, 14)
    y = sum(np.sin(h * ph) / h ** 1.1 for h in (1, 2, 3, 4, 5, 6, 7))
    return [ceq(y * (1 + 0.1 * wander(n, r, 5, 25)), [(200, -6), (400, 0), (1600, -4), (3000, -14), (6000, -40)])]


def tone(f, d, a=0.008, rel=0.05, h=(1, 0.3, 0.1)):
    m = secs(d)
    t = np.arange(m) / SR
    y = sum(g * np.sin(2 * np.pi * f * (i + 1) * t) for i, g in enumerate(h))
    return y * np.minimum(1, t / a) * np.clip((d - t) / rel, 0, 1)


@sound(rate=56)
def warn_pullup():
    """Two rising sweeps, repeated by the engine while the ground is close."""
    y = np.zeros(secs(0.62))
    for k in range(2):
        m = secs(0.24)
        t = np.arange(m) / SR
        ph = 2 * np.pi * np.cumsum(430 + 420 * (t / 0.24) ** 1.6) / SR
        place(y, (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)) * np.sin(np.pi * t / 0.24) ** 0.6, 0.3 * k)
    return [finish(lp(y, 3200), 1, 0.03)]


@sound(rate=56)
def warn_missile():
    y = np.zeros(secs(0.3))
    for k in range(2):
        place(y, tone(980, 0.075, 0.004, 0.03), 0.13 * k)
    return [finish(lp(y, 4200), 1, 0.03)]


@sound(rate=56)
def warn_soft():
    """Damage and low-ammunition cue: a muted double knock with pitch."""
    y = np.zeros(secs(0.5))
    for k, f in enumerate((392, 294)):
        place(y, tone(f, 0.2, 0.004, 0.17, (1, 0.45, 0.2, 0.08)), 0.15 * k)
    return [finish(lp(y, 2600), 1, 0.05)]


@sound(rate=64)
def nuke_siren():
    """Motor-driven chopper siren: two port rows spinning up, holding, winding down, answered by the hills."""
    n = secs(13.0)
    t = np.arange(n) / SR
    r = rng('siren')
    spin = np.where(t < 7.2, 1 - np.exp(-t / 1.7), (1 - np.exp(-7.2 / 1.7)) * np.exp(-(t - 7.2) / 2.6))
    y = np.zeros(n)
    for ports, g in ((1.0, 1.0), (1.2, 0.8)):
        ph = 2 * np.pi * np.cumsum(405 * ports * spin * (1 + 0.003 * wander(n, r, 0.5, 5))) / SR
        y += g * sum(np.sin(h * ph + h) / h ** 1.25 for h in range(1, 9))
    y *= spin ** 1.6
    y = eq(y, [(120, -10), (300, 0), (900, 0), (2000, -7), (4000, -18), (9000, -36)])
    y += lp(noise(n, r), 900) * spin ** 3 * 0.12
    return [finish(y / peak(y) + wet(y / peak(y), valley_ir(r, 3.6, 0.7), -5), 2, 2.5)]



def struck(f, d, r, bright=0.5):
    """Soft mallet on a bar."""
    m = secs(d)
    t = np.arange(m) / SR
    y = np.sin(2 * np.pi * f * t) * np.exp(-4.5 * t / d)
    y += bright * 0.4 * np.sin(2 * np.pi * f * 2.756 * t) * np.exp(-14 * t / d) + bright * 0.12 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-30 * t / d)
    k = secs(0.002)
    y[:k] *= np.linspace(0, 1, k)
    return y + bp(r.standard_normal(m), 400, 1800) * np.exp(-t / 0.004) * 0.08


def phrase(name, notes, length, bright=0.5):
    r = rng(name)
    y = np.zeros(secs(length))
    for f, at, g, d in notes:
        place(y, struck(f, d, r, bright), at, g)
    ir = valley_ir(r, 0.9, 1.3, 0.02)
    return finish(y / peak(y) + wet(y / peak(y), ir, -13), 1.5, 0.25)


@sound(rate=64)
def ui_reward():
    return [phrase('ur', [(784, 0, 0.8, 0.35), (1175, 0.07, 0.6, 0.45)], 0.7, 0.35)]


@sound(rate=64)
def ui_capture():
    return [phrase('ucp', [(294, 0, 1, 0.9), (440, 0.16, 0.8, 0.9), (587, 0.32, 0.7, 1.1)], 1.6, 0.3)]


@sound(rate=64)
def ui_lost():
    return [phrase('ul', [(392, 0, 0.9, 0.8), (294, 0.2, 1, 1.1)], 1.5, 0.25)]


@sound(rate=64)
def ui_ready():
    r = rng('urd')
    y = np.zeros(secs(0.4))
    place(y, clunk(r, 300, 0.07, 0.35, 2000, 0), 0, 1)
    place(y, clunk(r, 460, 0.05, 0.25, 2600, -6), 0.06, 0.5)
    return [finish(lp(y, 3600), 1.5, 0.1)]


@sound(rate=64)
def ui_lock():
    return [finish(lp(tone(740, 0.09, 0.004, 0.05, (1, 0.25)), 3000), 1, 0.02)]


@sound(rate=72)
def ui_win():
    return [phrase('uw', [(196, 0, 1, 2.2), (294, 0.22, 0.9, 2.2), (392, 0.44, 0.9, 2.2), (587, 0.72, 0.8, 2.6), (494, 0.72, 0.5, 2.6)], 3.6, 0.3)]


@sound(rate=72)
def ui_lose():
    return [phrase('uls', [(220, 0, 1, 2.0), (262, 0, 0.6, 2.0), (196, 0.5, 1, 2.2), (233, 0.5, 0.6, 2.2), (147, 1.05, 1, 2.6)], 3.8, 0.2)]


@sound(rate=56)
def radio_blip():
    r = rng('rb')
    n = secs(0.22)
    t = np.arange(n) / SR
    y = bp(r.standard_normal(n), 700, 2600) * np.exp(-0.5 * ((t - 0.05) / 0.03) ** 2) * 0.5 + tone(620, 0.22, 0.003, 0.12, (1, 0.2)) * np.exp(-t / 0.04)
    return [finish(y, 1, 0.05)]
