"""Buttons and switches of the menus and the action bar, cut from recordings of real ones. `SET` is the one the game gets; build.py ui_click ui_hover ... renders it."""
from dsp import *
from registry import SOUNDS, finish
from takes import shape, stack, take, weight

SET = 'catches'
WARM = [(90, -14), (220, -2), (500, 0), (1800, 0), (3500, -4), (6000, -11), (10000, -22), (16000, -36)]


def part(key, at, ms, pitch=1.0, tone=WARM):
    """One contact out of a recording, gone after about `ms`."""
    x = take(key, max(0, at - 0.0015), ms * 3 * pitch / 1000, ms * 2 * pitch / 1000, pitch)
    return eq(hp(shape(x, ms / 3000, ms / 3500, -60), 110), tone)


def knock(k, ms=26, pitch=0.85):
    return part('wo_castle', (0.328, 0.698, 1.615)[k % 3], ms, pitch)


def done(*layers, d=0.4):
    return finish(stack(d, *layers), 2, 0.012)


def dull(x, hz=1500):
    return lp(x, hz, 3)


def switches():
    cockpit = (28.868, 32.578, 26.158, 13.851)
    toggle = lambda k, pitch, ms=42: part('sw_p51', cockpit[k], ms, pitch)
    detent = lambda pitch, ms=22: part('sw_audi', 3.865, ms, pitch)
    breaker = lambda pitch, ms=60: part('sw_cut', 0.043, ms, pitch)
    no = lambda k: dull(breaker(0.62 - 0.04 * k, 40))
    return dict(
        ui_click=[done((toggle(k, (0.6, 0.57, 0.62, 0.55)[k]), 0, 0), (knock(k), 0.001, -5)) for k in range(4)],
        ui_hover=[done((detent(p, 12), 0, 0)) for p in (0.9, 0.84, 0.96)],
        ui_tab=[done((detent(p), 0, 0), (knock(k, 18, 1.1), 0.001, -7)) for k, p in enumerate((0.7, 0.65, 0.74))],
        ui_tick=[done((detent(p, 15), 0, 0)) for p in (0.8, 0.86, 0.75, 0.9)],
        ui_back=[done((toggle(k, 0.46, 50), 0, 0), (knock(k, 30, 0.7), 0.001, -3)) for k in (0, 1)],
        ui_select=[done((breaker(p), 0, 0), (knock(k, 30, 0.75), 0.002, -5)) for k, p in enumerate((0.8, 0.74))],
        ui_switch_on=[done((part('sw_p51', at, 34, 0.68), 0, 0), (knock(k, 18, 1.1), 0.001, -8)) for k, at in enumerate((11.730, 3.305, 32.895))],
        ui_switch_off=[done((part('sw_p51', at, 36, 0.54), 0, 0), (knock(k, 20, 0.95), 0.001, -7)) for k, at in enumerate((34.361, 32.895, 11.730))],
        ui_switch_no=[done((no(k), 0, 0)) for k in range(2)],
        ui_error=[done((no(0), 0, 0), (no(1), 0.085, -3))],
        ui_join=[done((breaker(0.82), 0, 0), (toggle(1, 0.6), 0.075, -3))],
        ui_start=[done((breaker(0.66, 80), 0, 0), (knock(1, 40, 0.6), 0.001, -3), (toggle(3, 0.5, 60), 0.1, -2))],
        ui_deploy=[done((breaker(0.7, 80), 0, 0), (knock(0, 40, 0.62), 0.001, -3), (breaker(0.6, 70), 0.11, -1))])


def table():
    sheet = lambda k, pitch=0.8, ms=44: part('pa_seq', (0.741, 8.128, 4.540, 2.693)[k], ms, pitch)
    laid = lambda pitch=0.9, ms=45: part('pa_mag', 0.003, ms, pitch)
    rustle = lambda k, pitch=0.75, ms=40: part(*(('pa_perg', 0.913), ('pa_thick', 0.005), ('pa_seq', 4.540), ('pa_perg', 0.738))[k], ms, pitch)
    touch = lambda pitch=1.0, ms=20: part('pa_shelf', 0.003, ms, pitch)
    piece = lambda k, pitch, ms=34: part('wo_king', (0.905, 1.990)[k], ms, pitch)
    return dict(
        ui_click=[done((rustle(k), 0, 0), (knock(k, 30, 1.05), 0.002, -3), (laid(0.95, 34), 0.002, -5)) for k in range(3)] + [done((rustle(3), 0, 0), (piece(0, 1.1, 30), 0.002, -3))],
        ui_hover=[done((sheet(k, 0.9, 26), 0, 0)) for k in range(3)],
        ui_tab=[done((sheet(k), 0, 0), (touch(), 0.012, -4)) for k in range(3)],
        ui_tick=[done((touch(p, 16), 0, 0)) for p in (1.0, 1.1, 0.92, 1.2)],
        ui_back=[done((part('pa_cat', 0.505, 70, 0.75), 0, 0), (laid(0.75, 40), 0.03, -2)), done((part('pa_page', 0.770, 70, 0.8), 0, 0), (laid(0.7, 40), 0.03, -2))],
        ui_select=[done((piece(k, 0.85, 45), 0, -1), (rustle(k + 1, 0.65, 50), 0.001, 0)) for k in (0, 1)],
        ui_switch_on=[done((rustle((1, 0, 3)[k], 0.85, 26), 0, 0), (knock(k, 20, 1.25), 0.014, -3)) for k in range(3)],
        ui_switch_off=[done((knock(k, 22, 0.95), 0, -2), (rustle((1, 0, 3)[k], 0.65, 30), 0.012, 0)) for k in range(3)],
        ui_switch_no=[done((dull(laid(p, 40), 900), 0, 0)) for p in (0.7, 0.64)],
        ui_error=[done((dull(laid(0.7, 40), 900), 0, 0), (dull(laid(0.62, 45), 900), 0.09, -1))],
        ui_join=[done((part('pa_cat', 0.420, 90, 0.85), 0, -2), (part('pa_book', 0.003, 60, 0.9), 0.08, 0))],
        ui_start=[done((part('pa_book', 0.003, 90, 0.8), 0, 0), (rustle(1, 0.6, 60), 0, -2), (knock(0, 30, 0.8), 0.11, -4))],
        ui_deploy=[done((piece(1, 0.72, 60), 0, 0), (part('pa_book', 0.003, 80, 0.72), 0.004, 0), (rustle(3, 0.6, 60), 0.004, -2), (knock(2, 36, 0.75), 0.13, -2))])


def catches():
    latch = lambda k, pitch=0.9, ms=48: part('ca_case', (10.388, 17.273, 18.198, 10.950)[k], ms, pitch)
    bolt = lambda pitch=0.8, ms=50: part('ca_1903', 1.113, ms, pitch)
    safety = lambda k, pitch=0.5, ms=26: part('ca_safe', (0.283, 2.296, 2.788)[k], ms, pitch)
    seated = lambda pitch=0.8, ms=70: part('ca_svd', 0.258, ms, pitch)
    no = lambda k: dull(latch(1, 0.6 - 0.05 * k, 40), 1100)
    return dict(
        ui_click=[done((latch(k, (0.88, 0.95, 0.84)[k]), 0, 0), (knock(k, 34, 0.8), 0.001, -6)) for k in (0, 1, 2)] + [done((latch(0, 0.76), 0, 0), (safety(1, 0.45, 30), 0.001, -6), (knock(1, 30, 0.9), 0.001, -9))],
        ui_hover=[done((latch(k, 1.15, 12), 0, 0)) for k in (0, 1, 2)],
        ui_tab=[done((safety(k, 0.52), 0, 0), (latch(k, 1.1, 18), 0.001, -3)) for k in range(3)],
        ui_tick=[done((latch(k, 1.25, 14), 0, 0)) for k in range(3)],
        ui_back=[done((part('ca_case', 2.566, 60, 0.85), 0, 0), (latch(2, 0.72), 0.045, -4)), done((part('ca_case', 2.566, 60, 0.78), 0, 0), (latch(1, 0.7), 0.045, -4))],
        ui_select=[done((bolt(p), 0, 0), (knock(k, 24, 0.8), 0.04, -5)) for k, p in enumerate((0.85, 0.78))],
        ui_switch_on=[done((safety(k, 0.55), 0, -2), (latch(k, 1.05, 24), 0.022, 0)) for k in range(3)],
        ui_switch_off=[done((latch(k, 0.8, 26), 0, 0), (safety(k, 0.45), 0.02, -5)) for k in range(3)],
        ui_switch_no=[done((no(k), 0, 0)) for k in range(2)],
        ui_error=[done((no(0), 0, 0), (no(1), 0.085, -2))],
        ui_join=[done((bolt(0.85), 0, 0), (latch(0, 0.85), 0.085, -1))],
        ui_start=[done((seated(0.72, 80), 0, 0), (latch(2, 0.7, 40), 0.12, -1))],
        ui_deploy=[done((bolt(0.75, 60), 0, -2), (seated(0.78, 80), 0.09, 0), (knock(1, 36, 0.7), 0.092, -4))])


SETS = dict(switches=switches, table=table, catches=catches)
NAMES = ['ui_click', 'ui_hover', 'ui_tab', 'ui_tick', 'ui_back', 'ui_select', 'ui_switch_on', 'ui_switch_off', 'ui_switch_no', 'ui_error', 'ui_join', 'ui_start', 'ui_deploy']
for name in NAMES:
    SOUNDS[name] = dict(fn=lambda n=name: SETS[SET]()[n], rate=96, loop=False, stereo=False)
