"""Guns and projectiles in flight."""
import numpy as np
from dsp import *
from registry import finish, fit, mix, sound
from scipy.signal import fftconvolve
from sources import ac25, ac25_valley, m2, rec, repitch
from takes import take


def real_tail(slow, n, start=0.05):
    """Recorded valley echo of a gunshot, slowed down for bigger calibres."""
    v = repitch(ac25_valley(), 1 / slow)[secs(start):]
    v = v * np.clip(np.arange(len(v)) / secs(0.12), 0, 1)
    return fit(fade_out(v, len(v) / SR * 0.55), n)


def cannon(name, k, slow, size, sharp, length, tail_db):
    r = rng(f'{name}{k}')
    n = secs(length)
    shots = ac25()
    a = repitch(shots[(k * 2) % len(shots)], 1 / slow)
    b = repitch(shots[(k * 2 + 5) % len(shots)], 1 / (slow * 1.5))
    crack = burst(n, r, (None, None, None, -8, -4, 0, 0, -3, -8, -14), (1, 1, 1, .12, .1, .08, .06, .045, .03, .02), 0.0001, 0.2)
    place(crack, friedlander(secs(0.03), 0.0011), 0, 3)
    body = thump(n, 150 / size, 46 / size ** 0.5, 0.045 * size, 0.42 * size ** 0.6) + 0.8 * fit(friedlander(secs(0.2), 0.0045 * size), n)
    gas = burst(n, r, (2, 4, 3, 1, -3, -7, -11, -16, -22, None), (.9, .95, .85, .7, .5, .36, .25, .16, .1, .1), 0.004, 0.45)
    bark = burst(n, r, (None, None, None, 0, 1, 0, -2, -6, -12, None), (1, 1, 1, .26 * size, .2 * size, .15, .11, .08, .05, 1), 0.0004, 0.5)
    dry = mix(n, (a, 0), (b, -5), (crack, -4 + sharp), (bark, -3), (hp(body, 28), 0.5), (gas, -7))
    dry = drive(dry, 2.3)
    dry = hp(eq(dry, [(30, -3), (60, 1.5), (110, 2), (260, -1), (700, 0), (2500, 0.5), (6000, -1), (14000, -5)]), 26)
    ir = valley_ir(rng(f'valley{k}'), length)
    m = momentary(dry)
    y = dry + mix(n, (real_tail(1.35 * size ** 0.4, n), m + tail_db), (wet(dry, ir, -9), m + tail_db - 1))
    return finish(y, 4.5, 0.9)


@sound(rate=88)
def cannon_s():
    return [cannon('cs', k, 1.55, 0.72, 1.5, 2.8, -16.5) for k in range(3)]


@sound(rate=88)
def cannon_m():
    return [cannon('cm', k, 1.95, 1.0, 0.5, 3.4, -16) for k in range(3)]


@sound(rate=88)
def cannon_l():
    return [cannon('cl', k, 2.35, 1.3, 1.0, 3.8, -15.5) for k in range(3)]


@sound(rate=88)
def cannon_xl():
    return [cannon('cx', k, 2.8, 1.6, -2.5, 4.2, -15) for k in range(2)]


@sound(rate=56)
def cannon_far():
    """Heard from roughly a kilometre: no crack, a thump that rolls round the valley."""
    out = []
    for k in range(4):
        r = rng(f'far{k}')
        n = secs(4.4)
        a = lp(repitch(ac25()[k * 2], 1 / 3.0), 900)
        body = thump(n, 95, 44, 0.07, 0.6, 0.008)
        roll = burst(n, r, (0, 3, 2, -1, -6, -13, None, None, None, None), (2.2, 2.0, 1.7, 1.2, .8, .5, 1, 1, 1, 1), 0.03, 0.7)
        dry = drive(mix(n, (a, 0), (body, -1), (roll, -8)), 1.6)
        t = lp(real_tail(1.8 + 0.12 * k, n, 0.03), 1100)
        y = dry + mix(n, (t, momentary(dry) - 7), (lp(wet(dry, valley_ir(r, 4.0, 0.6, 0.2), -4), 700), momentary(dry) - 9))
        y[:secs(0.012)] *= np.linspace(0, 1, secs(0.012))
        out.append(finish(eq(hp(y, 28), [(30, -4), (70, 0), (300, 0), (900, -3), (2500, -16)]), 4, 1.2))
    return out


@sound(rate=80)
def cannon_in():
    """Own gun from inside the turret: muffled slam, hull ring, recoil stroke and run-out."""
    out = []
    for k in range(3):
        r = rng(f'cin{k}')
        n = secs(2.4)
        blast = lp(cannon('cin', k, 2.2, 1.2, -6, 2.4, -20), 520, 2)
        hull = lp(modal(n, r, 74, 34, 0.55, 0.75, 0.55, -2.5, 1900, 900), 1700)
        slam = thump(n, 120, 52, 0.04, 0.3)
        mech = np.zeros(n)

        def clunk(f, d):
            return modal(secs(0.5), r, f, 26, 0.7, d, 0.7, -2, 7000, 2600) + 0.5 * burst(secs(0.5), r, (None, -3, 0, 0, -2, -4, -8, -14, None, None), (1, .12, .1, .08, .05, .04, .03, .02, 1, 1))
        slide = bp(r.standard_normal(secs(0.34)), 300, 2400) * np.sin(np.linspace(0, np.pi, secs(0.34))) ** 1.6
        place(mech, clunk(190, 0.22), 0.055, 1.0)
        place(mech, slide / rms(slide) * 0.09, 0.09)
        place(mech, clunk(150, 0.3), 0.43 + 0.02 * k, 1.25)
        place(mech, clunk(420, 0.12), 0.6 + 0.03 * k, 0.5)
        y = drive(mix(n, (blast, 0), (slam, 1), (hull, -7), (mech, -5.5)), 1.5)
        out.append(finish(hp(y, 28), 4, 0.4))
    return out


def _ac(k, ratio, length, low=0.0):
    r = rng(f'ac{k}{ratio}')
    n = secs(length)
    x = fit(repitch(ac25()[k], ratio), n)
    sub = thump(n, 130, 58, 0.03, 0.16)
    crack = burst(n, r, (None, None, None, None, -8, -3, 0, -1, -5, -12), (1, 1, 1, 1, .05, .045, .035, .025, .02, .015), 0.0001, 0.2)
    return drive(mix(n, (x, 0), (sub, -7 + low), (crack, -12)), 1.5)


@sound(rate=80)
def ac_shot():
    return [finish(fade_out(_ac(k, 1.0, 0.5), 0.3), 4, 0.05) for k in range(6)]


@sound(rate=80)
def ac_heavy():
    """35-57 mm."""
    return [finish(fade_out(_ac(k + 2, 0.78, 0.65, 3), 0.35), 4, 0.05) for k in range(4)]


@sound(rate=56)
def ac_far():
    out = []
    for k in range(4):
        n = secs(1.6)
        x = lp(repitch(ac25()[k + 1], 0.72), 1300)
        t = lp(real_tail(1.1, n, 0.05), 1200)
        y = mix(n, (fit(x, n), 0), (thump(n, 105, 60, 0.03, 0.2, 0.004), -4), (t, -9))
        out.append(finish(hp(y, 40), 3, 0.7))
    return out


@sound(rate=80)
def mg_heavy():
    """12.7 mm."""
    out = []
    for k, x in enumerate(m2()):
        n = secs(0.42)
        tick = burst(n, rng(f'm{k}'), (None, None, None, -9, -5, -2, 0, -2, -6, -12), (1, 1, 1, .05, .045, .04, .03, .02, .015, .01), 0.0001, 0.2)
        y = mix(n, (fade_out(fit(x, n), 0.3), 0), (thump(n, 170, 78, 0.015, 0.09), -9), (tick, -9))
        out.append(finish(eq(drive(y, 1.4), [(60, 0), (500, -2.5), (700, -3), (1000, -1), (3000, 0), (9000, -2)]), 4, 0.04))
    return out


@sound(rate=72)
def mg_light():
    """7.62 mm coax."""
    out = []
    for k, x in enumerate(m2()[:7]):
        n = secs(0.32)
        tick = burst(n, rng(f'ml{k}'), (None, None, None, None, -6, -2, 0, -1, -5, -10), (1, 1, 1, 1, .035, .03, .025, .018, .012, .01), 0.0001, 0.2)
        y = mix(n, (fade_out(fit(repitch(x, 1.33), n), 0.22), 0), (thump(n, 230, 120, 0.01, 0.05), -10), (tick, -8))
        out.append(finish(eq(hp(drive(y, 1.3), 90), [(60, -4), (300, 0), (800, -2), (3000, 0), (9000, -2)]), 4, 0.03))
    return out


@sound(rate=48)
def mg_far():
    out = []
    for k in range(4):
        n = secs(0.8)
        y = mix(n, (lp(fit(repitch(m2()[k], 0.95), n), 1900), 0), (lp(real_tail(0.85, n, 0.05), 1500), -9))
        out.append(finish(hp(y, 90), 3, 0.4))
    return out


def rolling(x, body, slack=1.0):
    """What is left of a recorded shot once the shot itself is over: it may only ever get quieter."""
    n = secs(0.09)
    c = np.concatenate([[0], np.cumsum(np.concatenate([x, np.zeros(n)]) ** 2)])
    env = np.sqrt((c[n:len(x) + n] - c[:len(x)]) / n) + 1e-9
    y = x * np.minimum(1, np.minimum.accumulate(env) * db(slack) / env)
    t = np.arange(len(x)) / SR
    low = lp(y, 1400)
    y = low * np.exp(-t / 1.3) + (y - low) * np.exp(-t / 0.55)
    return y * np.clip((t - body * 0.3) / body, 0, 1) ** 1.5


def street(r):
    n = secs(1.7)
    y = burst(n, r, (None, -8, -3, 0, 0, -1, -4, -9, -17, None), (1, 1.1, 1.2, 1.2, 1.1, 1.0, .8, .55, .35, 1), 0.02, 0.3)
    y /= rms(y)
    for at in (0.021, 0.034, 0.052, 0.071, 0.098, 0.133, 0.181, 0.24):
        y[secs(at)] += r.choice((-1, 1)) * 60 * np.exp(-at / 0.11)
    return y


def end(x, body, tail=0.9):
    return [finish(fade_out(rolling(k, body), 0.8), 2, tail) for k in x]


def late(key, at, d, pitch, low):
    return hp(take(key, at, d, 0.6, pitch), low, 3)


@sound(rate=72)
def end_ac_open():
    """20-57 mm: the last shot of a burst rolling away. All `end_` clips begin with that shot, whose own bang is left out."""
    n = secs(2.8)
    return end([mix(n, (late('gu_field', at, 2.6, 0.72, 45), 0), (fit(ac25()[k][secs(0.0):], n), -5)) for k, at in ((1, 17.548), (3, 45.013), (6, 5.048))], 0.07)


@sound(rate=72)
def end_ac_wood():
    return end([late('gu_forest', at, 2.7, p, 45) for at, p in ((4.92, 1.0), (18.14, 1.0), (29.95, 0.95))], 0.08)


@sound(rate=72)
def end_ac_town():
    n = secs(2.4)
    return end([mix(n, (fit(fftconvolve(ac25()[k][:secs(0.35)], street(rng(f'stra{k}'))), n), 0), (late('gu_ak', at, 1.8, 0.7, 45), -4)) for k, at in ((0, 1.218), (2, 16.218), (4, 31.383))], 0.06)


@sound(rate=64)
def end_mg_open():
    return end([late('gu_field', at, 2.4, p, 80) for at, p in ((17.548, 1.0), (45.013, 1.05), (5.048, 0.95))], 0.05)


@sound(rate=64)
def end_mg_wood():
    return end([late('gu_forest', at, 2.7, p, 130) for at, p in ((4.92, 1.3), (18.14, 1.35), (29.95, 1.25))], 0.05)


@sound(rate=64)
def end_mg_town():
    n = secs(2.0)
    return end([mix(n, (fit(fftconvolve(m2()[k][:secs(0.2)], street(rng(f'strm{k}'))), n), 0), (late('gu_ak', at, 2.0, 1.0, 90), -3)) for k, at in ((0, 1.218), (2, 16.218), (4, 31.383))], 0.045)


def gun_loop(name, n, guns, dull=16000):
    """Sustained fire as a periodic train of recorded rounds: (rounds/s, source, pitch, dB, body s)."""
    r = rng(name)
    out = np.zeros(n)
    for rate, src, pitch, g, body in guns:
        shots = [fade_out(repitch(s, pitch)[:secs(body)], body * 0.6) for s in (ac25() if src == 'ac' else m2())]
        shots = [s / db(momentary(s)) for s in shots]
        count = max(1, round(rate * n / SR))
        off = r.random()
        for i in range(count):
            p = (i + off + r.normal(0, 0.012)) / count
            s = shots[r.integers(len(shots))] * db(g + r.normal(0, 0.6))
            np.add.at(out, (int(p * n) + np.arange(len(s))) % n, s)
    out = np.tanh(out / rms(out) * 0.55)
    return ceq(out, [(25, -18), (45, 0), (90, 2), (300, 0), (dull * 0.6, 0), (dull, -9), (20000, -20)])


@sound(loop=True, rate=88)
def gun_gau8():
    return [gun_loop('gau8', secs(2.4), [(65, 'ac', 0.95, 0, 0.16)])]


@sound(loop=True, rate=88)
def gun_m61():
    return [gun_loop('m61', secs(2.0), [(100, 'ac', 1.3, 0, 0.09)])]


@sound(loop=True, rate=80)
def gun_gsh():
    return [gun_loop('gsh', secs(2.4), [(27, 'ac', 0.9, 0, 0.25)])]


@sound(loop=True, rate=80)
def gun_mgs():
    """Six wing-mounted heavy machine guns, each at its own rate."""
    return [gun_loop('mgs', secs(2.6), [(12.2 + 0.31 * k, 'm2', 0.97 + 0.02 * k, 0, 0.2) for k in range(6)])]


@sound(loop=True, rate=80)
def gun_mixed():
    """30 mm hub cannon plus two synchronised machine guns."""
    return [gun_loop('mix', secs(2.8), [(10.8, 'ac', 0.85, 0, 0.3), (14.6, 'm2', 1.05, -6, 0.2), (15.1, 'm2', 1.08, -6, 0.2)])]


@sound(rate=72)
def crack_shell():
    """Bow shock of a supersonic shell passing close, then the torn air behind it."""
    out = []
    for k in range(4):
        r = rng(f'crk{k}')
        n = secs(0.9)
        t = np.arange(n) / SR
        nw = np.zeros(n)
        m = secs(0.0024 + 0.0005 * k)
        nw[:m] = np.linspace(1, -1, m)
        rip = bp(r.standard_normal(n), 500, 5200) * np.exp(-t / 0.075) * (1 - np.exp(-t / 0.004))
        hiss = noise(n, r, [(200, -20), (900, 0), (3000, -3), (9000, -14)]) * np.exp(-t / 0.2) * (1 - np.exp(-t / 0.02))
        echo = np.zeros(n)
        for q in range(5):
            place(echo, lp(nw[:secs(0.05)], 2200 - 250 * q), 0.05 + 0.07 * q * r.uniform(0.8, 1.2), 0.3 / (1 + q))
        y = drive(mix(n, (lp(nw, 9000), 0), (rip, -5), (hiss, -11), (echo, -9)), 1.6)
        out.append(finish(hp(y, 60), 3, 0.3))
    return out


@sound(rate=64)
def snap_bullet():
    out = []
    for k in range(5):
        r = rng(f'snp{k}')
        n = secs(0.35)
        t = np.arange(n) / SR
        nw = np.zeros(n)
        m = secs(0.0006 + 0.0001 * k)
        nw[:m] = np.linspace(1, -1, m)
        z = bp(r.standard_normal(n), 1400, 7500) * np.exp(-t / 0.022)
        zz = bp(r.standard_normal(n), 900, 2600) * np.exp(-t / 0.07) * (1 - np.exp(-t / 0.006))
        out.append(finish(hp(mix(n, (lp(nw, 11000), 0), (z, -4), (zz, -9)), 250), 3, 0.15))
    return out


@sound(loop=True, rate=56)
def shell_whistle():
    """Falling bomb. Pitch and level are driven live from its motion."""
    r = rng('whistle')
    n = secs(3.0)
    t = np.arange(n) / SR
    f = np.round(760 * n / SR) / (n / SR)
    ph = 2 * np.pi * f * t + 0.5 * wander(n, r, 0.6, 5)
    tone = np.sin(ph) + 0.35 * np.sin(2 * ph + 1) + 0.12 * np.sin(3 * ph)
    tone *= 1 + 0.25 * wander(n, r, 1, 9)
    air = noise(n, r, [(80, -20), (400, -6), (900, 0), (2500, -8), (8000, -22)])
    return [tone * 0.7 + air * 0.55]


@sound(rate=80)
def rocket_launch():
    out = []
    for k in range(3):
        r = rng(f'rkt{k}')
        n = secs(1.5)
        t = np.arange(n) / SR
        whoosh = burst(n, r, (-6, -2, 0, 0, 0, -1, -3, -6, -12, None), (.8, .9, .9, .9, .8, .7, .5, .35, .2, 1), 0.012, 0.5)
        tear = bp(r.standard_normal(n), 900, 6500) * np.exp(-t / 0.22) * (1 - np.exp(-t / 0.02)) * np.exp(0.6 * wander(n, r, 30, 110))
        pop = burst(n, r, (None, 0, 0, -2, -4, -5, -7, -10, -16, None), (1, .15, .12, .1, .07, .05, .04, .03, .02, 1), 0.0002)
        out.append(finish(drive(mix(n, (whoosh, 0), (tear, -7), (pop, -3)), 1.5), 3, 0.5))
    return out


@sound(rate=80)
def missile_launch():
    out = []
    for k in range(2):
        r = rng(f'msl{k}')
        n = secs(2.4)
        kick = burst(n, r, (0, 2, 1, 0, -2, -4, -6, -10, -15, None), (.35, .35, .3, .25, .18, .12, .09, .06, .04, 1), 0.0006)
        roar = burst(n, r, (-3, 0, 1, 1, 0, -1, -4, -8, -14, None), (1.8, 1.9, 1.9, 1.7, 1.4, 1.1, .8, .5, .3, 1), 0.06, 0.6)
        out.append(finish(drive(mix(n, (kick, 0), (roar, -1)), 1.8), 3, 0.8))
    return out


@sound(loop=True, rate=64)
def missile_loop():
    r = rng('mloop')
    n = secs(3.0)
    x = noise(n, r, [(40, -10), (90, -1), (250, 0), (900, -3), (3000, -8), (9000, -20)])
    x *= np.exp(0.28 * wander(n, r, 9, 45))
    return [np.tanh(x * 0.8 + 0.25 * np.maximum(x, 0) ** 2)]


@sound(rate=64)
def bomb_release():
    from hits import clunk
    r = rng('brel')
    y = np.zeros(secs(0.6))
    place(y, clunk(r, 230, 0.12, 0.5, 2400, 3), 0, 1)
    place(y, clunk(r, 150, 0.14, 0.4, 1500, 2), 0.07, 0.7)
    return [finish(lp(y, 4000), 2, 0.15)]
