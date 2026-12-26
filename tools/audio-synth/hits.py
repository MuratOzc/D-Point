"""Explosions, impacts and mechanical one-shots, layered from recordings of real ones."""
import numpy as np
from dsp import *
from registry import finish, fit, mix, sound
from sources import ac25, rec, repitch
from guns import real_tail
from takes import hit, shape, stack, swell, take, texture, weight


def explosion(name, k, slow, size, length, clods, tail_db=-15):
    r = rng(f'{name}{k}')
    n = secs(length)
    shots = ac25()
    a = repitch(shots[(k * 3 + 1) % len(shots)], 1 / slow)
    front = 0.6 * fit(friedlander(secs(0.3), 0.004 * size), n) + thump(n, 105 / size ** 0.5, 36 / size ** 0.35, 0.07 * size, 0.6 * size ** 0.7)
    fire = burst(n, r, (3, 5, 4, 1, -3, -7, -11, -16, -23, None), (1.5 * size ** .4, 1.4 * size ** .4, 1.2 * size ** .4, .95, .7, .5, .35, .22, .14, 1), 0.006, 0.6)
    crack = burst(n, r, (None, None, -2, 0, 0, -1, -2, -5, -10, None), (1, 1, .3 * size ** .5, .26 * size ** .5, .2 * size ** .5, .15, .11, .07, .04, 1), 0.0002, 0.4)
    dry = drive(mix(n, (a, 0), (hp(front, 26), 1.5), (fire, -4), (crack, -3.5)), 2.4)
    m = momentary(dry)
    y = dry + mix(n, (real_tail(1.5 * size ** 0.4, n), m + tail_db), (wet(dry, valley_ir(r, min(length, 4)), -9), m + tail_db - 1), (debris(n, r, clods, 0.35 * size ** 0.4, 0.22 * size ** 0.4), m - 17))
    return finish(hp(eq(y, [(28, -4), (55, 1), (120, 2), (350, -1), (1200, -0.5), (4000, -1), (12000, -6)]), 24), 5, 1.0)


BLASTS = {
    's': ((('ex_gn3', 1.25), ('ex_mortar', 1.2)), (('ex_gmed', 1.25), ('ex_gn3', 1.1)), (('ex_mortar', 1.1), ('ex_urban', 1.25)), (('ex_urban', 1.15), ('ex_gmed', 1.1))),
    'm': ((('ex_real', 1.0), ('ex_mortar', 0.88)), (('ex_urban', 0.92), ('ex_real', 0.9)), (('ex_gmed', 0.85), ('ex_out', 1.0)), (('ex_mortar', 0.8), ('ex_g8', 1.0)), (('ex_out', 0.9), ('ex_gn3', 0.8))),
    'l': ((('ex_out', 0.72), ('ex_real', 0.76)), (('ex_g8', 0.76), ('ex_urban', 0.7)), (('ex_real', 0.68), ('ex_deep', 0.95)), (('ex_g7', 0.75), ('ex_gmed', 0.65))),
    'xl': ((('ex_big', 0.7), ('ex_real', 0.55)), (('ex_g8', 0.58), ('ex_deep', 0.75)), (('ex_out', 0.55), ('ex_big', 0.62))),
}


def fallout(r, n, first, spread, count):
    y = np.zeros(n)
    for _ in range(count):
        key, d = (('st_dirt', 0.9), ('st_soil', 0.8), ('st_dcol', 1.0), ('st_earth', 0.9), ('bu_dirt', 0.8))[r.integers(5)]
        x = hit(key, int(r.integers(30)), d, 0.4, r.uniform(0.75, 1.15))
        at = first + r.gamma(2.2, spread)
        place(y, x * db(-momentary(x)) * np.exp(r.normal(0, 0.6)), at, np.exp(-0.5 * at / (first + spread)))
    return y


def blast(size, k, big, length, count, tail_db):
    r = rng(f'blast{size}{k}')
    n = secs(length)
    (a, pa), (b, pb) = BLASTS[size][k]
    front = fit(friedlander(secs(0.3), 0.004 * big), n) * 0.6 + thump(n, 105 / big ** 0.5, 36 / big ** 0.35, 0.07 * big, 0.6 * big ** 0.7)
    shots = ac25()
    full, fall = {'s': (0.12, 0.4), 'm': (0.2, 0.6), 'l': (0.35, 0.9), 'xl': (0.6, 1.5)}[size]
    dry = drive(stack(length, (shape(take(a, 0, None, 0.8, pa, -20), full, fall, -34), 0, 0), (shape(take(b, 0, None, 0.8, pb, -20), full, fall, -34), 0.004, -2),
                      (repitch(shots[(k * 3 + 1) % len(shots)], 0.62 / big ** 0.75), 0, -3), (hp(front, 26), 0, -1)), 2.0)
    m = momentary(dry)
    y = dry + mix(n, (real_tail(1.5 * big ** 0.4, n), m + tail_db), (wet(dry, valley_ir(r, min(length, 4)), -9), m + tail_db - 1), (fallout(r, n, 0.35 * big ** 0.5, 0.2 * big ** 0.5, count), m - 15))
    return finish(hp(eq(y, [(28, -4), (55, 1), (120, 1), (350, 0), (1200, 0), (5000, 0), (13000, -3)]), 26), 5, 1.0)


@sound(rate=88)
def he_s():
    return [blast('s', k, 0.65, 2.6, 7, -15) for k in range(4)]


@sound(rate=88)
def he_m():
    return [blast('m', k, 1.0, 3.6, 14, -15) for k in range(5)]


@sound(rate=88)
def he_l():
    return [blast('l', k, 1.45, 5.0, 24, -15) for k in range(4)]


@sound(rate=88)
def he_xl():
    return [blast('xl', k, 2.1, 7.5, 40, -13) for k in range(3)]


def thunder(k, n):
    """Recorded thunder, used as the rolling part of very large distant blasts."""
    a = (6.55, 8.5, 11.2, 11.9)[k]
    x = hp(rec('thunder', a, a + n / SR), 28)
    return fade_out(x * np.exp(-np.arange(len(x)) / SR / 1.6), 1.5)


@sound(rate=64)
def boom_far():
    out = []
    for k in range(5):
        r = rng(f'bf{k}')
        n = secs(6.0)
        body = shape(take(('ex_far', 'ex_gfar', 'ex_deep', 'ex_under', 'ex_big')[k], 0, 4.5, 2.0, (0.9, 0.95, 0.75, 1.0, 0.6)[k], -20), 0.8, (9, 9, 9, 9, 0.8)[k])
        blow = take(('ex_out', 'ex_g8', 'ex_urban', 'ex_real', 'ex_mortar')[k], 0, None, 1.0, 0.6, -20)
        dry = drive(stack(6, (lp(body, 700), 0, 0), (lp(blow, 420), 0.01, 0), (thunder(k % 4, n), 0.1, -7)), 1.6)
        t = lp(real_tail(2.1 + 0.1 * k, n, 0.03), 700)
        y = dry + mix(n, (t, momentary(dry) - 7), (lp(wet(dry, valley_ir(r, 4.4, 0.5, 0.25), -4), 600), momentary(dry) - 8))
        y[:secs(0.02)] *= np.linspace(0, 1, secs(0.02))
        out.append(finish(eq(hp(y, 27), [(28, -3), (60, 0), (250, 0), (700, -3), (2000, -14)]), 4, 1.6))
    return out


@sound(rate=88)
def cookoff():
    out = []
    for k in range(3):
        r = rng(f'cook{k}')
        n = secs(6.0)
        t = np.arange(n) / SR
        env = (1 - np.exp(-t / 0.14)) * np.exp(-np.maximum(t - 1.8, 0) / 1.2)
        jet = fit(texture('fi_house', r, 6.0, 1.0, 0.7), n) * env
        roar = noise(n, r, [(35, -6), (80, 2), (220, 1), (700, -1), (2200, -5), (6000, -11), (14000, -20)]) * np.exp(0.34 * wander(n, r, 6, 28)) * env
        hiss = fit(take('ld_smoke', 1.3, 4.5, 2.0, 0.8), n) * env
        pops = np.zeros(n)
        for _ in range(26):
            x = fade_out(lp(repitch(ac25()[r.integers(9)], r.uniform(0.55, 1.1))[:secs(0.5)], r.uniform(1500, 9000)), 0.2)
            place(pops, x, 0.1 + r.gamma(2, 0.85), db(r.uniform(-16, 0)))
        out.append(finish(drive(stack(6, (jet, 0, 0), (roar, 0, -1), (hiss, 0, -7), (fade_out(pops, 0.5), 0, -2), (fit(texture('fi_cracker', r, 5.0, 1.0, 0.6), n) * env, 0, -6), (take('ex_gn3', 0, None, 0.6, 0.7), 0, 1)), 1.7), 4, 1.6))
    return out


WHINES = ((121.23, 0.55, 0.62), (117.51, 0.33, 0.45), (24.58, 0.54, 0.7), (63.27, 0.30, 0.42), (37.24, 0.39, 0.5), (81.25, 0.30, 0.4), (34.44, 0.39, 0.55), (89.23, 0.47, 0.6))
"""Tumbling shots among the passes of `bu_by`: start, length, pitch."""


@sound(rate=80)
def ricochet():
    out = []
    for k, (at, d, pitch) in enumerate(WHINES):
        r = rng(f'ric{k}')
        n = secs(1.6)
        t = np.arange(n) / SR
        whine = fit(take('bu_by', at, d, d * 0.7, pitch), n)
        f1 = (560, 640, 720, 600, 820, 900, 980, 700)[k]
        f = f1 * (1 + 1.1 * np.exp(-t / 0.3))
        ph = 2 * np.pi * np.cumsum(f * (1 + 0.014 * wander(n, r, 3, 25))) / SR
        spin = 2 * np.pi * np.cumsum(r.uniform(50, 120) * (0.45 + 0.55 * np.exp(-t / 0.7))) / SR
        away = (np.sin(ph) + 0.4 * np.sin(1.503 * ph + 1) + 1.6 * bp(r.standard_normal(n), 600, 2600)) * (0.55 + 0.45 * np.sin(spin)) ** 1.5 * (1 - np.exp(-t / 0.05)) * np.exp(-t / 0.28)
        smack = take('bu_ric', (0.0, 2.44, 4.79, 7.2)[k % 4], 0.4, 0.25, r.uniform(0.9, 1.2))
        out.append(finish(stack(1.6, (smack, 0, 0), (take('bu_metal', 0, None, 0.3, r.uniform(0.8, 1.2)), 0, -3), (whine, 0.02, -1), (away, 0.03, -15)), 3, 0.4))
    return out


def splinters(r, d=1.2, pitch=1.0):
    return stack(d, (take('me_scrapfall', 0, None, 0.4, pitch * r.uniform(0.9, 1.15)), 0, 0), (hit('me_rebar', 0, 0.9, 0.5, pitch * r.uniform(0.9, 1.2)), 0.07, -8),
                 (take('me_deb97', r.uniform(0.6, 2.2), 1.0, 0.6, pitch * r.uniform(1.0, 1.2)), 0.1, -3))


@sound(rate=88)
def clang_ap():
    """A shell stopped by thick armour, heard from outside: dead, heavy strike with a short plate ring."""
    out = []
    for k in range(5):
        r = rng(f'clg{k}')
        plate, pitch = (('me_plate', 0.78), ('me_tank', 0.9), ('me_c69', 0.85), ('me_c52', 0.9), ('me_barrel', 0.7))[k]
        blow = hit('me_axe', k, 0.6, 0.35, (0.62, 0.7, 0.55, 0.66, 0.74)[k])
        shot = hit('bu_armor', (0, 1, 2, 8, 12)[k], 0.3, 0.2, (0.62, 0.7, 0.56, 0.66, 0.6)[k])
        ring = shape(take(plate, 0, 1.8, 0.9, pitch), 0.02, 0.3, -34)
        y = stack(1.8, (blow, 0, 0), (shot, 0, 0), (ring, 0, -2), (take('me_sledge', 0, 0.9, 0.5, 0.66), 0.002, -2), (thump(secs(0.6), 170, 62, 0.02, 0.2), 0, -4), (splinters(r), 0.09, -16))
        out.append(finish(hp(drive(y, 1.8), 34, 3), 4, 0.4))
    return out


@sound(rate=88)
def pen_ap():
    out = []
    for k in range(5):
        r = rng(f'pen{k}')
        crunch, pitch = (('me_crash199', 0.9), ('me_jolt', 0.7), ('me_c50', 0.85), ('me_crash199', 0.75), ('me_c69', 0.7))[k]
        at = 0.14 if crunch == 'me_jolt' else 0.0
        inner = lp(take(('ex_gn3', 'ex_mortar', 'ex_gmed', 'ex_real', 'ex_gn3')[k], 0, 1.3, 0.7, 0.62), 500)
        y = stack(2.4, (shape(take(crunch, at, 1.6, 0.8, pitch), 0.08, 0.35, -30), 0, 0), (hit('bu_armor', 3 + k, 0.3, 0.2, 0.5), 0, 0), (hit('me_axe', k + 1, 0.6, 0.35, 0.5), 0.003, -1),
                  (inner, 0.025, 0), (take('me_rust', (0.1, 0.96, 1.92, 2.86, 0.33)[k], 0.9, 0.5, 0.8), 0.05, -9), (splinters(r, 1.5, 0.9), 0.14, -12), (splinters(r, 1.5, 0.75), 0.42, -18))
        out.append(finish(hp(shape(drive(y, 2.1), 0.2, 0.42, -30), 34, 3), 4, 0.5))
    return out


def loose(r, d, low=0.75, high=1.05):
    y = np.zeros(secs(d))
    for _ in range(9):
        x = hit(('me_box', 'me_oil', 'me_chassis', 'ch_heavy')[r.integers(4)], int(r.integers(30)), 0.45, 0.3, r.uniform(low, high))
        place(y, x * db(-momentary(x)), 0.02 + r.gamma(1.4, 0.13), r.uniform(0.3, 1))
    return y


@sound(rate=88)
def int_clang():
    """Own armour stops a round: the whole hull rings around the crew."""
    out = []
    for k in range(5):
        r = rng(f'icl{k}')
        bell, pitch = (('me_tank', 0.72), ('me_c52', 0.8), ('me_anvil', 0.9), ('me_barrel', 0.62), ('me_door', 0.85))[k]
        hull = shape(take(bell, 0, 3.0, 1.6, pitch, -14), 0.1, 0.55, -30)
        y = stack(3.2, (lp(hull, 4200), 0, 0), (lp(hit('me_axe', k + 2, 0.7, 0.4, 0.45), 3600), 0, 1), (lp(take('me_sledge', 0, None, 0.6, 0.5), 3000), 0.004, -1),
                  (thump(secs(0.9), 120, 46, 0.03, 0.4), 0, -1), (loose(r, 1.6), 0.06, -14))
        out.append(finish(hp(drive(y, 1.7), 32, 3), 4, 0.8))
    return out


@sound(rate=88)
def int_pen():
    out = []
    for k in range(4):
        r = rng(f'ipn{k}')
        bang = shape(take(('ex_gn3', 'ex_real', 'ex_mortar', 'ex_gn3')[k], 0, 1.5, 0.8, (0.85, 0.9, 0.8, 0.7)[k]), 0.12, 0.35, -30)
        tear = shape(take(('me_crash199', 'me_c50', 'me_crash199', 'me_c69')[k], 0, 1.8, 0.9, (0.75, 0.7, 0.62, 0.66)[k]), 0.12, 0.32, -30)
        hull = shape(take(('me_tank', 'me_door', 'me_anvil', 'me_c52')[k], 0, 3.0, 1.6, 0.66, -14), 0.1, 0.5, -30)
        y = stack(3.4, (lp(bang, 6500), 0, 1), (tear, 0, 0), (lp(hull, 3600), 0, -3), (thump(secs(1.0), 105, 40, 0.05, 0.6), 0, 0), (splinters(r, 1.5, 1.1), 0.03, -8), (loose(r, 1.8), 0.1, -11))
        out.append(finish(hp(drive(y, 2.2), 32, 3), 5, 0.8))
    return out


@sound(rate=72)
def hit_small():
    """Machine-gun rounds on armour."""
    out = []
    for k in range(8):
        r = rng(f'hsm{k}')
        iron = hit('me_iron', k, 0.35, 0.28, r.uniform(0.7, 1.0))
        tick = take('bu_metal', 0, 0.45, 0.3, (0.9, 1.15, 1.35, 1.0, 1.5, 0.8, 1.25, 1.05)[k])
        plate = hit('me_axe', k, 0.3, 0.2, r.uniform(1.2, 1.7))
        lead = take('bu_22', 0.0, 0.25, 0.18, r.uniform(1.1, 1.6))
        out.append(finish(shape(stack(0.5, (tick, 0, 0), (plate, 0, -3), (lead, 0, -5), (iron, 0.001, -12)), 0.02, 0.09, -40), 3, 0.15))
    return out


@sound(rate=80)
def dirt_hit():
    out = []
    for k in range(5):
        r = rng(f'drt{k}')
        n = secs(1.8)
        y = stack(1.8, (take('bu_dirt', 0.05, 0.9, 0.5, (0.5, 0.58, 0.46, 0.54, 0.62)[k]), 0, 0), (hit('st_soil', k * 2, 0.9, 0.5, 0.8), 0, 0), (weight(hit('st_shed', k, 0.9, 0.5, 0.7), 200), 0, -1),
                  (hit('st_dirt', k * 3, 0.8, 0.5, 0.8), 0.01, -2), (fallout(r, n, 0.12, 0.12, 9), 0, -7))
        out.append(finish(hp(drive(y, 1.5), 34, 3), 3, 0.5))
    return out


@sound(rate=64)
def dirt_small():
    out = []
    for k in range(8):
        r = rng(f'dsm{k}')
        a = take('bu_dirt', (0.05, 0.52, 0.75)[k % 3], 0.3, 0.2, r.uniform(0.85, 1.35))
        b = hit('st_dirt', k * 2 + 1, 0.3, 0.2, r.uniform(1.0, 1.4))
        out.append(finish(shape(stack(0.45, (a, 0, 0), (b, 0.002, -5), (hit('st_earth', k * 3, 0.35, 0.25, 1.2), 0.04, -11)), 0.03, 0.09, -36), 3, 0.15))
    return out


@sound(rate=80)
def stone_hit():
    out = []
    for k in range(5):
        r = rng(f'stn{k}')
        n = secs(1.9)
        smack = (('st_hit15', 0.75), ('st_ri53', 0.75), ('st_hit41', 0.7), ('st_ri92', 0.72), ('st_hit15', 0.6))[k]
        bits = np.zeros(n)
        for _ in range(16):
            x = hit(('st_onst', 'st_ondeb', 'st_multi', 'st_smash')[r.integers(4)], int(r.integers(40)), 0.35, 0.2, r.uniform(1.0, 1.7))
            at = 0.05 + r.gamma(1.6, 0.16)
            place(bits, x * db(-momentary(x)) * np.exp(r.normal(0, 0.6)), at, np.exp(-1.6 * at))
        y = stack(1.9, (hit(smack[0], 0, 0.8, 0.5, smack[1]), 0, 0), (take('bu_rock', 0, 0.8, 0.4, 0.62 + 0.05 * k), 0, 0), (take('st_smash', (0.0, 0.7, 1.54, 0.0, 0.7)[k], 0.9, 0.5, 0.8), 0.004, -2),
                  (weight(hit('st_boulder', k, 0.8, 0.5, 0.8), 220), 0, -2), (bits, 0, -7), (take('st_dusty', 0.5 * k, 1.4, 0.8), 0.15, -17))
        out.append(finish(hp(drive(y, 1.5), 34, 3), 3, 0.5))
    return out


def clunk(r, f, d, n=0.5, hard=2600, low=0.0):
    """Heavy steel parts meeting."""
    m = secs(n)
    y = modal(m, r, f, 28, 0.62, d, 0.7, -1.8, 8000, hard)
    b = burst(m, r, (None, -2, 0, 0, -1, -3, -6, -11, -18, None), (1, .09, .08, .06, .045, .035, .025, .02, .015, 1), 0.0002)
    return (y / rms(y) + 0.8 * b / rms(b)) * 0.05 + thump(m, 180, 75, 0.02, 0.12) * 0.25 * db(low)


@sound(rate=72, stereo=True)
def nuke_blast():
    """The pressure front arrives: one overwhelming slam that will not stop rolling."""
    n = secs(20.0)
    t = np.arange(n) / SR
    slam = thump(n, 62, 24, 0.25, 3.4, 0.004) + 0.8 * fit(friedlander(secs(1.2), 0.022), n)
    hit = fit(explosion('nk', 0, 4.6, 2.8, 8.0, 200, -8), n)
    ch = []
    for c in range(2):
        r = rng(f'nuke{c}')
        crack = burst(n, r, (None, 0, 1, 1, 0, 0, -2, -5, -10, None), (1, .6, .5, .42, .34, .26, .18, .12, .08, 1), 0.0003, 0.4)
        swell = 0.75 * np.exp(-t / 3.6) + 0.5 * np.exp(-0.5 * ((t - 5.6) / 1.9) ** 2) + 0.3 * np.exp(-0.5 * ((t - 10.5) / 2.6) ** 2)
        roll = noise(n, r, [(20, -4), (38, 3), (80, 2), (200, -2), (600, -9), (2000, -19), (8000, -36)]) * np.exp(0.42 * wander(n, r, 0.4, 5)) * (1 - np.exp(-t / 0.25)) * swell
        wind = noise(n, r, [(60, -8), (250, 0), (900, -2), (3000, -8), (9000, -20)]) * np.exp(0.35 * wander(n, r, 0.7, 7)) * (1 - np.exp(-np.maximum(t - 0.5, 0) / 1.0)) * np.exp(-np.maximum(t - 2.6, 0) / 2.4)
        storm = np.zeros(n)
        for q, at in enumerate((0.7, 3.4, 6.6, 9.8)):
            x = lp(repitch(hp(rec('thunder', (6.4, 8.3, 11.0, 11.8)[(q + c) % 4], 17.5), 24), 0.7), 900)
            place(storm, fade_out(x * np.clip(np.arange(len(x)) / SR / 0.5, 0, 1), 3.0), at, 0.85 ** q)
        fall = debris(n, r, 500, 2.0, 1.4, 180, 3200, 0.03)
        ch.append(mix(n, (slam, 2), (hit, 1), (crack, -3), (roll, 0), (storm, 0), (wind, -8), (fall, -15)))
    y = np.stack(ch, 1)
    y = np.tanh(y / np.abs(y).max() * 2.6)
    y = np.stack([hp(eq(y[:, c], [(22, -3), (45, 1), (150, 1), (600, 0), (4000, -2), (12000, -8)]), 22) for c in range(2)], 1)
    y *= (np.clip((20 - t) / 6, 0, 1) ** 1.3 * db(np.interp(t, (0, 0.7, 3, 8, 14, 20), (0, 0, -4, -8, -12, -16))))[:, None]
    y = y / np.abs(y).max() * db(3)
    return [np.stack([limit(y[:, 0]), limit(y[:, 1])], 1)]


@sound(rate=64)
def nuke_flash():
    """The seconds of light before the sound: the world drops out, only a thin searing hiss."""
    r = rng('nflash')
    n = secs(3.4)
    t = np.arange(n) / SR
    y = noise(n, r, [(150, -26), (800, -10), (2600, 0), (6000, -2), (12000, -10)]) * np.exp(0.3 * wander(n, r, 20, 90))
    y *= np.minimum(1, t / 0.05) * np.exp(-t / 0.95)
    return [finish(lp(y, 9000), 2, 0.8)]
