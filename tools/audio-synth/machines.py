"""Machines and what happens to them: loading, tow cable, ramming, flaps, tracks coming off, ice, water, fire."""
import numpy as np
from dsp import *
from registry import finish, fit, sound
from engines import lmix
from hits import loose, splinters
from takes import even, hit, level, ring, shape, stack, swell, take, texture, weight


@sound(rate=72)
def load_grab():
    out = []
    for k, at in enumerate((3.23, 10.29, 25.91, 30.16)):
        r = rng(f'lgr{k}')
        y = stack(1.0, (take('ld_trolley', at, 0.85, 0.3, r.uniform(0.95, 1.08)), 0, 0), (take('ch_latch', 1.28, 0.3, 0.2, 1.2), 0.02, -9), (hit('ld_50cal', k * 3, 0.5, 0.3, 0.55), 0.45, -10))
        out.append(finish(hp(y, 60), 3, 0.2))
    return out


@sound(rate=72)
def load_ram():
    """Shell slides up the breech and seats."""
    out = []
    for k in range(4):
        r = rng(f'lrm{k}')
        slide = swell(texture('me_dragsm', r, 0.34, 0.06, 0.62), 0.26)
        seat = take('ld_tks', (0.64, 0.87, 1.05, 0.64)[k], 0.5, 0.3, (0.7, 0.75, 0.68, 0.62)[k])
        y = stack(1.0, (slide, 0, -5), (seat, 0.27, 0), (hit('ld_hatchc', (1, 5, 10, 7)[k], 0.6, 0.35, 1.15), 0.275, -3))
        out.append(finish(hp(y, 50), 3, 0.2))
    return out


@sound(rate=72)
def breech_close():
    """Heavy block slams home. This is the reload cue."""
    out = []
    for k in range(4):
        slam = (('ld_hatchk', 1.14), ('ld_hatchc', 11.585), ('ld_hatcht', 0.60), ('ld_hatchk', 5.225))[k]
        y = stack(1.0, (take('ld_tks', (0.64, 0.87, 0.64, 1.05)[k], 0.2, 0.12, 1.1), 0, -9), (take(slam[0], slam[1], 0.8, 0.45, (1.0, 1.12, 1.2, 0.95)[k]), 0.07, 0),
                  (hit('me_axe', k, 0.45, 0.3, 0.8), 0.072, -7), (take('ld_tks', 0.87, 0.2, 0.12, 1.25), 0.24, -13))
        out.append(finish(hp(y, 45), 3, 0.25))
    return out


@sound(rate=72)
def case_clank():
    out = []
    for k, at in enumerate((22.835, 23.625, 24.545, 43.625, 45.225)):
        r = rng(f'cas{k}')
        y = stack(1.7, (take('ld_eject', at, 1.0, 0.6, r.uniform(1.0, 1.15)), 0, 0), (hit('ld_eject', k + 6, 0.6, 0.4, 1.25), 0.2 + 0.05 * k, -8), (take('ld_case', 0.40, 0.3, 0.2, 0.8), 0.46 + 0.06 * k, -13))
        out.append(finish(hp(y, 90), 2.5, 0.3))
    return out


@sound(rate=72)
def autoloader():
    """Carousel index, hoist and chain rammer."""
    turn = take('fl_b25', 0.36, 1.35, 0.3, 1.2)
    lift = take('fl_b25', 11.36, 1.55, 0.3, 1.35)
    y = stack(3.0, (turn, 0.02, -2), (hit('ld_hatchc', 2, 0.5, 0.3, 1.3), 0.95, -3), (lift, 1.0, -3), (hit('ld_hatchk', 0, 0.5, 0.3, 1.35), 1.98, -2),
              (take('ch_move', 0.0, 0.8, 0.3, 0.9), 1.55, -7), (take('ld_tks', 0.64, 0.7, 0.4, 0.72), 2.18, 0), (take('ld_hatchk', 1.14, 0.7, 0.4, 0.95), 2.3, 1))
    return [finish(hp(y, 50), 3, 0.3)]


@sound(rate=64)
def gear_shift():
    out = []
    for k in range(4):
        r = rng(f'gsh{k}')
        y = stack(0.8, (hit('ld_hatchc', (1, 5, 6, 10)[k], 0.6, 0.35, r.uniform(0.6, 0.72)), 0.05, 0), (take(('ui_lever1', 'ui_lever2', 'ui_lever3', 'ui_lever1')[k], 0, None, 0.15, 0.55), 0, -6), (hit('me_chassis', k * 7, 0.4, 0.25, 0.7), 0.12, -7))
        out.append(finish(hp(lp(y, 3400), 40), 3, 0.2))
    return out


@sound(rate=80)
def track_break():
    out = []
    for k in range(2):
        r = rng(f'trkb{k}')
        links = stack(2.6, (take('ch_heavy', (4.05, 8.0)[k], 2.2, 0.8, 0.6), 0, 0), (take('ch_metal', (3.0, 9.0)[k], 2.2, 0.8, 0.62), 0.05, -3), (take('me_deb97', 0.6, 2.4, 1.0, 0.7), 0.1, 0), (take('me_chassis', (3, 14)[k], 2.0, 0.8, 0.7), 0.1, -3))
        y = stack(3.2, (hit('me_axe', k * 2, 0.6, 0.35, 0.6), 0, 2), (hit('bu_armor', k, 0.3, 0.2, 0.55), 0, 1), (links, 0.04, 0), (weight(hit('st_shed', k, 1.0, 0.6, 0.7), 200), 0.5, -4), (splinters(r, 1.2, 0.8), 0.1, -12))
        out.append(finish(hp(shape(drive(y, 1.5), 0.7, 0.9, -28), 36, 3), 4, 0.8))
    return out


@sound(rate=72)
def tow_hook():
    out = []
    for k in range(3):
        y = stack(1.5, (take('ch_drop', (0.22, 0.55, 0.96)[k], 0.5, 0.3, 0.62), 0, 0), (take('ch_heavy', (0.28, 2.44, 5.18)[k], 0.8, 0.4, 0.8), 0.05, -4), (take('ch_smith', 0.03, 0.6, 0.4, 0.7), 0.42 + 0.04 * k, -2),
                  (hit('ld_hatchc', (2, 5, 9)[k], 0.4, 0.25, 1.4), 0.43 + 0.04 * k, -4), (take('ch_latch', 1.27, 0.3, 0.2, 1.0), 0.62, -8))
        out.append(finish(hp(y, 60), 3, 0.3))
    return out


@sound(rate=72)
def tow_tight():
    out = []
    for k in range(3):
        y = stack(2.2, (swell(take('ch_heavy', (4.05, 8.03, 10.15)[k], 0.5, 0.1, 0.9), 0.3), 0, -8), (take('ch_stay', (0.0, 3.9, 14.43)[k], 1.6, 0.9, (0.8, 0.9, 0.72)[k]), 0.36, 0),
                  (take('me_creak13', (0.2, 1.5, 3.1)[k], 1.4, 0.7, 0.8), 0.37, -6), (hit('me_chassis', 9 * k + 3, 0.6, 0.4, 0.6), 0.37, -2), (weight(take('me_sledge', 0, None, 0.5, 0.55), 260), 0.37, -4))
        out.append(finish(hp(y, 38, 3), 3, 0.6))
    return out


@sound(loop=True, rate=72)
def tow_strain():
    r = rng('tws')
    n = secs(6.0)
    wire = even(ring('ch_wire', 6.0, 1.0, r, 28.0, 0.8, 120))
    creak = ring('me_creak13', 3.0, 0.8, r, 0.3, 0.72, 60)
    creak = np.tile(creak, 2)[:n]
    return [lmix((wire, -3), (even(creak, 0.4), 0), (np.tile(even(ring('me_squeal', 3.0, 0.7, r, 0.4, 0.55, 80), 0.4), 2)[:n], -9))]


@sound(rate=80)
def tow_snap():
    out = []
    for k in range(3):
        crack = hit('bu_armor', (0, 2, 8)[k], 0.3, 0.2, (0.8, 0.9, 0.72)[k])
        whip = take('bu_by', (117.51, 63.27, 81.25)[k], 0.45, 0.3, 0.75)
        y = stack(2.6, (crack, 0, 0), (take('ch_stay', (7.93, 14.43, 20.27)[k], 1.6, 0.9, 1.15), 0, 0), (whip, 0.05, -4), (hit('me_iron', k, 0.8, 0.6, 0.6), 0.004, -7),
                  (take('ch_heavy', (2.44, 6.75, 0.28)[k], 1.3, 0.6, 0.85), 0.3, -5), (take('ch_drop', 0.55, 1.2, 0.5, 0.7), 0.36, -7))
        out.append(finish(hp(drive(y, 1.4), 38, 3), 4, 0.7))
    return out


@sound(rate=80)
def ram_light():
    out = []
    for k in range(5):
        r = rng(f'rml{k}')
        y = stack(1.3, (hit('ld_hatchc', (1, 5, 6, 7, 10)[k], 0.9, 0.5, (0.62, 0.7, 0.58, 0.66, 0.74)[k]), 0, 0), (hit('me_chassis', k * 11, 0.7, 0.4, 0.7), 0.006, -1), (take('me_sledge', 0, 0.8, 0.5, 0.5), 0.002, -3),
                  (loose(r, 0.9, 0.8, 1.2), 0.03, -13), (take('me_scrharsh', 1.7 * k + 0.4, 0.5, 0.35, 0.7), 0.03, -10))
        out.append(finish(hp(shape(drive(y, 1.4), 0.08, 0.26, -32), 36, 3), 4, 0.4))
    return out


@sound(rate=88)
def ram_heavy():
    out = []
    for k in range(5):
        r = rng(f'rmh{k}')
        main, pitch = (('me_c50', 0.7), ('me_jol14', 0.8), ('me_crash199', 0.7), ('me_car1', 0.62), ('me_c69', 0.6))[k]
        y = stack(2.8, (shape(take(main, 0, 2.2, 1.1, pitch, -16), 0.12, 0.5, -28), 0, 0), (take('me_sledge', 0, None, 0.6, 0.42), 0, 0), (hit('me_axe', k, 0.7, 0.4, 0.42), 0.003, -2),
                  (take('me_drag', 2.0 + 6 * k, 1.1, 0.6, 0.75), 0.06, -6), (weight(hit('st_shed', k, 1.0, 0.6, 0.62), 180), 0, 0), (loose(r, 1.5, 0.65, 1.0), 0.06, -9), (splinters(r, 1.4, 0.8), 0.2, -14))
        out.append(finish(hp(drive(y, 1.8), 34, 3), 4, 0.8))
    return out


@sound(loop=True, rate=80)
def scrape_loop():
    r = rng('scr')
    a = even(ring('me_drag', 6.0, 1.0, r, 14.0, 0.85))
    b = even(ring('me_scrharsh', 6.0, 1.0, r, 6.0, 0.8))
    c = even(ring('me_scrlong', 6.0, 1.0, r, 10.0, 0.7))
    return [lmix((a, 0), (b, -3), (c, -11))]


@sound(loop=True, rate=80)
def push_loop():
    r = rng('psh')
    a = even(ring('me_drag', 6.0, 1.0, r, 26.0, 0.62))
    earth = np.tile(even(ring('st_rslide', 3.0, 0.6, r, None, 0.75), 0.8), 2)
    hull = ring('me_ship', 6.0, 1.0, r, 9.0, 1.1)
    links = even(ring('ch_metal', 6.0, 1.0, r, 4.0, 0.6))
    return [lmix((a, 0), (earth, -2), (hull, -1), (links, -7))]


@sound(rate=88)
def heavy_fall():
    out = []
    for k in range(4):
        r = rng(f'hvf{k}')
        body = take(('me_car1', 'me_cardrop', 'me_car10', 'me_cardrop')[k], (0.408, 3.695, 0.581, 7.44)[k], 1.7, 0.9, (0.6, 0.55, 0.58, 0.64)[k])
        settle = 0.34 + 0.06 * k
        y = stack(3.2, (shape(body, 0.14, 0.45, -30), 0, 0), (weight(hit('st_house', (0, 3, 6, 10)[k], 1.2, 0.7, 0.55), 170), 0, 1), (take('me_sledge', 0, None, 0.6, 0.4), 0, -2), (weight(hit('st_shed', k + 2, 0.8, 0.5, 0.6), 220), settle, -7),
                  (hit('me_chassis', 7 * k + 5, 0.7, 0.4, 0.55), settle, -9), (loose(r, 1.7, 0.6, 0.95), 0.05, -9), (take('st_dcol', 0, 1.6, 0.9, 0.8), 0.06, -13))
        out.append(finish(hp(drive(y, 1.6), 32, 3), 4, 0.9))
    return out


@sound(rate=80)
def stone_fall():
    out = []
    for k in range(3):
        y = stack(2.6, (shape(hit('st_house', (0, 3, 6)[k], 1.4, 0.8, 0.56), 0.12, 0.4, -30), 0, 0), (weight(take('st_boulder', 0, None, 0.5, 0.5), 200), 0, 1), (hit('st_onst', 5 + 3 * k, 0.6, 0.4, 0.6), 0.3 + 0.07 * k, -8),
                  (take('st_dcol', 0, 1.6, 0.9, 0.8), 0.05, -9))
        out.append(finish(hp(drive(y, 1.4), 34, 3), 4, 0.8))
    return out


@sound(loop=True, rate=72)
def stone_drag():
    r = rng('sdr')
    a = np.tile(even(ring('st_rslide', 3.0, 0.6, r, None, 0.55), 0.8), 2)
    b = even(ring('st_stream', 6.0, 1.0, r, 0.4, 0.6), 0.8)
    c = even(ring('me_drag', 6.0, 1.0, r, 14.0, 0.45))
    return [even(drive(lmix((a, 0), (b, -3), (lp(c, 700), -2)), 3.0), 0.7, 0.2)]


@sound(loop=True, rate=72)
def flap_motor():
    return [even(ring('fl_b17', 4.0, 0.8, None, 6.0, 1.0, 60), 0.5)]


@sound(rate=72)
def flap_stop():
    return [finish(hp(take('fl_b17', 19.88, 0.9, 0.4, 1.0), 45), 3, 0.2), finish(hp(take('fl_b25', 7.38, 0.8, 0.5, 1.1), 45), 3, 0.2)]


@sound(rate=72)
def flap_gear():
    y = stack(3.0, (take('fl_b25', 18.22, 2.7, 0.5, 1.0), 0, 0), (take('fl_b17', 19.88, 0.9, 0.4, 0.85), 2.2, -4))
    return [finish(hp(y, 40), 3, 0.3)]


def sing(x, reach, d, low=140):
    n = secs(d)
    f = np.fft.rfftfreq(2 * n, 1 / SR)
    g = np.maximum(f, low)
    delay = reach * (np.sqrt(low / g) - np.sqrt(low / (SR / 2)))
    phase = -2 * np.pi * np.cumsum(delay) * (f[1] - f[0])
    return np.fft.irfft(np.fft.rfft(fit(x, 2 * n)) * np.exp(1j * phase) * (f > low * 0.8), 2 * n)[:n]


@sound(rate=80)
def ice_crack():
    out = []
    for k in range(7):
        r = rng(f'icr{k}')
        snap = hit(('ic_thick', 'ic_b2', 'ic_b189', 'ic_thick', 'ic_kettle', 'ic_b2', 'ic_thick')[k], (0, 9, 3, 2, 1, 14, 3)[k], 0.4, 0.25, r.uniform(0.75, 1.0))
        far = (0.45, 0.8, 0.3, 1.1, 0.6, 0.36, 0.9)[k]
        pew = sing(snap[:secs(0.05)], far, 1.6, (170, 130, 210, 120, 150, 230, 140)[k])
        again = sing(snap[:secs(0.05)], far * 1.9, 1.9, 120)
        y = stack(2.4, (snap, 0, 0), (pew, 0.004, 1), (again, 0.07 + 0.05 * far, -9), (take('ic_b2', 0.3 + 0.35 * k, 0.6, 0.4, 0.8), 0.02, -6), (weight(take('ic_gl1', 0.6, 1.4, 0.8, 1.1), 240), 0, -5))
        out.append(finish(hp(y, 45, 3), 4, 0.6))
    return out


@sound(rate=88)
def ice_break():
    out = []
    for k in range(4):
        r = rng(f'ibr{k}')
        n = secs(5.5)
        crash = take(('ic_gl3', 'ic_gl2', 'ic_gl3', 'ic_gl2')[k], (0.2, 0.5, 0.2, 0.5)[k], 2.6, 1.2, (0.8, 0.9, 0.66, 0.75)[k])
        plates = np.zeros(n)
        for _ in range(18):
            x = hit(('ic_kettle', 'ic_b78', 'ic_thick', 'ic_b189', 'ic_lake3', 'ic_deb')[r.integers(6)], int(r.integers(30)), 0.7, 0.4, r.uniform(0.5, 0.95))
            at = 0.05 + r.gamma(1.6, 0.5)
            place(plates, x * db(-momentary(x)) * np.exp(r.normal(0, 0.5)), at, np.exp(-0.45 * at))
        y = stack(5.5, (crash, 0, 0), (take('ic_lake1', 0.05, 1.7, 0.7, 0.8), 0, 0), (plates, 0, -1), (take('ic_bw', 1.3, 2.4, 1.0, 0.75), 0.25, -3), (take(('wa_s8', 'wa_far', 'wa_dive', 'wa_s8')[k], (0, 0, 1.0, 0)[k], 3.6, 1.6, 0.8), 0.35, -3),
                  (take('ic_crunch', 2 + 5 * k, 1.6, 0.7, 0.7), 0.0, -9), (weight(take('ic_gl4', 3.0, 2.4, 1.2, 0.85), 200), 0, -2))
        out.append(finish(hp(drive(y, 1.4), 36, 3), 4, 1.4))
    return out


@sound(rate=88)
def ice_hole():
    out = []
    for k in range(3):
        r = rng(f'iho{k}')
        n = secs(4.5)
        shards = np.zeros(n)
        for _ in range(30):
            x = hit(('ic_smash', 'ic_short', 'ic_deb', 'ic_lake3', 'ic_b2')[r.integers(5)], int(r.integers(40)), 0.4, 0.25, r.uniform(0.8, 1.3))
            at = 0.5 + r.gamma(2.4, 0.4)
            place(shards, x * db(-momentary(x)) * np.exp(r.normal(0, 0.6)), at)
        snap = hit('ic_thick', k, 0.5, 0.3, 0.7)
        y = stack(4.5, (take('ic_gl4', 2.95, 2.6, 1.2, (0.95, 0.85, 1.05)[k]), 0, 0), (snap, 0, 0), (sing(snap[:secs(0.05)], 0.9 + 0.3 * k, 2.0, 120), 0.01, -4), (take(('wa_proj', 'wa_s8', 'wa_far')[k], 0, 2.6, 1.2, 0.85), 0.05, -2), (shards, 0, -7))
        out.append(finish(hp(drive(y, 1.4), 36, 3), 4, 1.2))
    return out


@sound(rate=80)
def splash():
    out = []
    for k in range(4):
        key, at = (('wa_proj', 0), ('wa_s8', 0), ('wa_far', 0), ('wa_dive', 6.7))[k]
        y = stack(3.0, (take(key, at, 2.8, 1.2, (0.9, 1.0, 1.0, 0.85)[k]), 0, 0), (take('wa_rock', (0.0, 8.2, 18.9, 8.2)[k], 1.6, 0.7, 0.75), 0, -2))
        out.append(finish(hp(y, 36, 3), 3, 0.8))
    return out


@sound(rate=72)
def smoke_pop():
    out = []
    for k in range(4):
        r = rng(f'smk{k}')
        y = stack(2.0, (take('ld_smoke', 0, 1.0, 0.6, (0.9, 1.0, 1.12, 1.22)[k]), 0, 0), (take('ld_smoke', 1.35 + 0.8 * k, 1.8, 1.3, r.uniform(0.95, 1.1)), 0.05, -14))
        out.append(finish(hp(y, 38, 3), 3, 0.6))
    return out


@sound(rate=72)
def flare_pop():
    return [finish(hp(take('sm_flare', 0.862, 1.3, 0.7, p), 60), 3, 0.5) for p in (1.0, 1.12, 1.25, 0.9)]


@sound(rate=88)
def barrel_burst():
    out = []
    for k in range(3):
        r = rng(f'bbu{k}')
        y = stack(3.0, (take(('ex_gn3', 'ex_mortar', 'ex_real')[k], 0, 1.8, 0.9, (1.1, 1.05, 1.15)[k]), 0, 1), (take('me_plate', 0, 2.4, 1.2, (0.62, 0.7, 0.56)[k]), 0, 0), (take('me_crash199', 0, 1.4, 0.7, 1.1), 0.004, -2),
                  (take('me_rebar', 0, 2.2, 1.2, 0.7), 0.01, -9), (splinters(r, 1.6, 0.9), 0.25, -8), (hit('me_oil', 4 * k, 1.0, 0.6, 0.6), 0.6, -9))
        out.append(finish(hp(drive(y, 1.9), 36, 3), 5, 1.0))
    return out


@sound(loop=True, rate=80)
def fire_loop():
    r = rng('fir')
    a = ring('fi_house', 9.0, 1.5, r, 60.0)
    b = ring('fi_low', 9.0, 1.5, r, 30.0)
    c = ring('fi_stove', 9.0, 1.5, r, 12.0)
    return [lmix((even(a, 0.4, 1.2), 0), (b, -4), (c, -5))]


@sound(loop=True, rate=72)
def fire_small():
    r = rng('fis')
    return [lmix((ring('fi_camp', 8.0, 1.2, r, 20.0, 1.0, 90), 0), (ring('fi_low', 8.0, 1.2, r, 55.0, 1.1, 90), -3))]
