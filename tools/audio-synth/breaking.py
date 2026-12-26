"""Things that break: masonry, concrete, earth, timber, sheet iron, cars, glass, trees and straw; a tank driving through; airfield crews at work; bombs on the way down.

Built like the guns: every layer is a recording of the real thing, close to its own pitch, and only the balance is ours."""
import numpy as np
from dsp import *
from engines import lmix
from hits import clunk
from registry import finish, fit, mix, sound
from sources import cut, rec, repitch
from takes import hit, shape, stack, starts, swell, take, texture, weight

WALL = (0.55, 14.4, 27.2, 38.1, 49.2)
"""Where the five falls of `st_wall` begin."""


def pick(r, *of):
    return of[r.integers(len(of))]


def drop(r, low=0.8, high=1.15):
    k, key = int(r.integers(40)), pick(r, 'st_onst', 'st_ondeb', 'st_smash', 'st_multi', 'st_house')
    return hit(key, k, r.uniform(0.35, 0.8), 0.3, r.uniform(low, high))


def slab(r, low=0.62, high=0.85):
    key = pick(r, 'st_ri92', 'st_ri53', 'st_boulder', 'st_house', 'st_shed')
    return hit(key, int(r.integers(12)), 1.0, 0.5, r.uniform(low, high))


def ground(r, pitch=0.7):
    return weight(hit(pick(r, 'st_soil', 'st_shed'), int(r.integers(9)), 1.3, 0.7, pitch * r.uniform(0.9, 1.1)), 190)


def rain(r, n, count, first, spread, make, level=0.8, fade=0.45):
    y = np.zeros(n)
    for _ in range(count):
        at = first + r.gamma(1.8, spread)
        x = make(r)
        place(y, x * db(-momentary(x)) * np.exp(r.normal(0, level)), at, np.exp(-fade * at))
    return y


def trickle(r, d, up=0.25, hold=0.6, down=0.9):
    return swell(texture(pick(r, 'st_sand', 'st_pebbles', 'st_dusty'), r, d, 0.8, r.uniform(0.9, 1.1)), up, hold, down)


def done(y, crest=3.5, tail=0.8, low=36, points=None, env=None):
    y = hp(y, low, 3)
    if env:
        y = shape(y, *env)
    return finish(eq(y, points) if points else y, crest, tail)


@sound(rate=88)
def collapse_brick():
    out = []
    for k in range(5):
        r = rng(f'cbr{k}')
        n = secs(7.5)
        wall = take('st_wall', WALL[k], 6.2, 2.6, (0.86, 0.95, 0.8, 0.9, 1.0)[k])
        loud = take(('st_rubble8', 'st_rglass', 'st_rubble8', 'st_bdes1', 'st_rglass')[k], 0, None, 1.2, (0.8, 0.72, 0.68, 0.7, 0.8)[k])
        y = stack(7.5, (wall, 0, 0), (loud, 0.02, -1), (rain(r, n, 26, 0.05, 0.55, slab), 0, -3), (rain(r, n, 34, 0.3, 0.8, drop), 0, -7),
                  (rain(r, n, 5, 0.0, 0.35, ground, 0.4), 0, -1), (trickle(r, 4.5, 0.6, 1.2, 1.3), 2.0, -15))
        out.append(done(drive(y, 1.5), 3, 2.0, 38, [(40, 1), (150, 0), (1000, 0), (6000, -1), (14000, -4)], env=(0.9, 1.15, -26)))
    return out


@sound(rate=88)
def collapse_concrete():
    out = []
    for k in range(4):
        r = rng(f'cco{k}')
        n = secs(8)
        wall = take('st_wall', WALL[(k + 2) % 5] + 0.4, 6.0, 2.6, (0.66, 0.72, 0.6, 0.7)[k])
        quake = take('st_stream', (0, 2.5, 5, 1.2)[k], 5.0, 2.2, 0.85)
        steel = stack(4, (take('me_rebar', 0, 2.2, 1.2, 0.62), 0.25 + 0.2 * k, 0), (take('me_drag', 3 + 7 * k, 2.4, 1.0, 0.7), 0.3, 1))
        y = stack(8, (wall, 0, 0), (quake, 0.02, -2), (steel, 0.1, -13), (rain(r, n, 20, 0.0, 0.6, lambda q: slab(q, 0.45, 0.66)), 0, -1),
                  (rain(r, n, 18, 0.5, 0.9, drop), 0, -9), (rain(r, n, 6, 0.0, 0.5, lambda q: ground(q, 0.55), 0.4), 0, 1), (trickle(r, 5, 0.8, 1.4, 1.4), 2.2, -16))
        out.append(done(drive(y, 1.6), 3, 2.2, 38, [(35, 2), (120, 1), (1000, 0), (6000, -2), (14000, -6)], env=(1.1, 1.3, -26)))
    return out


@sound(rate=88)
def collapse_timber():
    out = []
    for k in range(4):
        r = rng(f'cti{k}')
        n = secs(6)
        crack = take('wd_tree1', (0.0, 1.0, 0.45, 1.6)[k], 2.3, 1.0, (0.85, 0.95, 0.75, 0.9)[k])
        fall = stack(4.5, (take('wd_fence', 0, None, 0.6, 0.72), 0, 0), (take('wd_logs', 0.3, None, 0.5, 0.8), 0.35 + 0.1 * k, 1), (take('wd_crash', 0, None, 0.6, 0.7), 0.15, 0),
                     (take('wd_scrap', 0.2, None, 0.6, 0.85), 0.9, -2), (take('wd_smash', 0, None, 0.4, 0.7), 1.0 + 0.15 * k, -2), (take('wd_logs', 0, None, 0.6, 0.7), 1.5, -4))
        boards = rain(r, n, 30, 0.35, 0.55, lambda q: hit(pick(q, 'wd_face', 'wd_end', 'wd_thud', 'wd_limb'), int(q.integers(30)), 0.5, 0.25, q.uniform(0.6, 1.0)))
        strain = take('wd_creak', 0, 1.6 + 0.2 * k, 0.5, 0.6)
        y = stack(6, (crack, 0, -1), (fall, 0.12, 1), (boards, 0, -3), (strain, 0, -14), (rain(r, n, 4, 0.4, 0.4, lambda q: ground(q, 0.8), 0.4), 0, -3), (trickle(r, 3, 0.4, 0.8, 0.9), 1.6, -17))
        out.append(done(drive(y, 1.4), 3, 1.6, 38, [(45, 1), (180, 0), (1000, 0), (8000, 0), (14000, -3)], env=(0.9, 0.95, -28)))
    return out


@sound(rate=88)
def collapse_sheet():
    out = []
    for k in range(4):
        r = rng(f'csh{k}')
        n = secs(6)
        crash = take(('me_car10', 'me_car5', 'me_deb55', 'me_car1')[k], 0, 3.4, 1.4, (0.7, 0.66, 0.75, 0.72)[k])
        fold = take('me_coll', 0.05, 3.6, 1.2, (0.8, 0.9, 0.72, 0.85)[k])
        bend = take('me_groan', (0.0, 1.5, 3.0, 4.2)[k], 3.0, 1.2, 1.15)
        loose = rain(r, n, 16, 0.2, 0.7, lambda q: hit(pick(q, 'me_cardrop', 'me_carsmash', 'me_oil', 'me_chassis', 'me_axe'), int(q.integers(30)), 0.7, 0.4, q.uniform(0.6, 0.95)))
        y = stack(6, (crash, 0, 0), (fold, 0.05, -1), (take('me_deb97', 0.1, 3, 1, 0.85), 0.4, -4), (bend, 0, -5), (loose, 0, -4), (take('me_sheet', 0.1, 3.4, 1.5, 0.8), 0.5, -7),
                  (rain(r, n, 4, 0.0, 0.4, ground, 0.4), 0, -2))
        out.append(done(drive(y, 1.5), 3, 1.6, 38, [(45, 1), (200, 0), (1500, 0), (5000, -2), (14000, -5)], env=(0.6, 0.9, -30)))
    return out


@sound(rate=80)
def break_brick():
    """One section of wall knocked out."""
    out = []
    for k in range(6):
        r = rng(f'bbr{k}')
        n = secs(3)
        smack = (('st_b16', 0), ('st_b61', 0), ('st_ri53', 0), ('st_b16', 2), ('st_boulder', 0), ('st_ri53', 1))[k]
        body = (('st_bdes2', 0.0), ('st_smash', 0.04), ('st_brick', 0.0), ('st_bdes1', 0.0), ('st_smash', 1.54), ('st_ondeb', 1.88))[k]
        y = stack(3, (hit(smack[0], smack[1], 0.7, 0.4, r.uniform(0.78, 0.95)), 0, 0), (take(body[0], body[1], 1.3, 0.6, r.uniform(0.8, 0.95)), 0.01, 0),
                  (rain(r, n, 12, 0.06, 0.2, drop), 0, -3), (take('st_rock8', 1.0 + 0.7 * k, 1.4, 0.8, 0.9), 0.12, -5), (ground(r, 0.95), 0.0, -4), (trickle(r, 1.9, 0.2, 0.35, 0.5), 0.6, -14))
        out.append(done(drive(y, 1.4), 3.5, 0.9, 38, [(60, 1), (250, 0), (3000, 0), (12000, -2)], env=(0.16, 0.36, -24)))
    return out


@sound(rate=80)
def break_concrete():
    out = []
    for k in range(5):
        r = rng(f'bco{k}')
        n = secs(3)
        y = stack(3, (slab(r, 0.55, 0.7), 0, 1), (take(('st_ri92', 'st_hit41', 'st_hitdeb', 'st_hit15', 'st_ri92')[k], 0, None, 0.5, r.uniform(0.6, 0.75)), 0, 0), (hit('st_hammer', 0, 0.4, 0.2, 0.7), 0, -5),
                  (rain(r, n, 7, 0.08, 0.22, lambda q: slab(q, 0.6, 0.9)), 0, -2), (rain(r, n, 9, 0.15, 0.28, drop), 0, -6), (ground(r, 0.75), 0, -1), (trickle(r, 1.6, 0.2, 0.3, 0.4), 0.7, -17))
        out.append(done(drive(y, 1.5), 3.5, 0.9, 38, [(50, 2), (250, 0), (3000, 0), (12000, -3)], env=(0.14, 0.34, -26)))
    return out


@sound(rate=72)
def break_earth():
    out = []
    for k in range(4):
        r = rng(f'bea{k}')
        y = stack(2.8, (take('st_soil', starts('st_soil')[k % len(starts('st_soil'))], 1.4, 0.8, r.uniform(0.85, 1.0)), 0, 0), (take('st_dirt', 0, None, 0.8, r.uniform(0.8, 1.0)), 0, -1),
                  (take('st_dcol', 0.35 * k, 2.0, 1.0, 0.9), 0.05, -5), (hit('st_multi', k, 0.7, 0.4, 0.8), 0.02, -5))
        out.append(done(drive(y, 1.3), 3, 0.9, 38, [(60, 1), (300, 0), (4000, -2), (12000, -6)], env=(0.18, 0.4, -26)))
    return out


@sound(rate=80)
def break_wood():
    """Fence, crate, door, plank wall."""
    out = []
    for k in range(6):
        r = rng(f'bwo{k}')
        n = secs(2.4)
        first = (('wd_smash', 0.0, 1.3), ('wd_fence', 0.36, 1.2), ('wd_crash', 0.0, 1.5), ('wd_fence', 0.0, 1.6), ('wd_snap', 0.55, 0.4), ('wd_smash', 0.3, 0.9))[k]
        snaps = rain(r, n, 5, 0.0, 0.06, lambda q: take('wd_snap', 0.55 + q.uniform(0, 0.08), 0.2, 0.08, q.uniform(0.6, 0.95)))
        boards = rain(r, n, 7, 0.12, 0.17, lambda q: hit(pick(q, 'wd_face', 'wd_end', 'wd_limb', 'wd_panel', 'wd_drop'), int(q.integers(30)), 0.4, 0.2, q.uniform(0.75, 1.1)))
        y = stack(2.4, (take(first[0], first[1], first[2], 0.5, r.uniform(0.82, 0.98)), 0, 0), (snaps, 0, -2), (take('wd_crack', 0.15 + 0.1 * (k % 3), 0.8, 0.4, r.uniform(0.75, 0.95)), 0.0, -4),
                  (take('wd_tear', 0, None, 0.3, 0.85), 0.02, -7), (boards, 0, -3), (hit('wd_thud', k, 0.6, 0.35, 0.85), 0.01, -3))
        out.append(done(drive(y, 1.3), 3.5, 0.6, 45, [(90, 1), (300, 1), (3000, 0), (12000, -1)], env=(0.2, 0.3, -26)))
    return out


@sound(rate=80)
def break_sheet():
    out = []
    for k in range(6):
        r = rng(f'bsh{k}')
        n = secs(2.4)
        first = (('me_carsmash', 0.82, 1.2), ('me_cardrop', 3.7, 1.3), ('me_jolt', 0.13, 1.4), ('me_cardrop', 7.43, 1.4), ('me_carsmash', 3.86, 1.8), ('me_crash90', 0.0, 1.6))[k]
        y = stack(2.4, (take(first[0], first[1], first[2], 0.6, r.uniform(0.8, 0.95)), 0, 0), (hit('me_oil', k + 1, 0.7, 0.45, r.uniform(0.7, 0.85)), 0, -3), (take('me_deb97', 0.4 * k, 1.1, 0.7, 0.95), 0.05, -7),
                  (take('me_sheet20', 0.25 * k, 0.9, 0.5, 0.9), 0.1, -8), (rain(r, n, 5, 0.2, 0.2, lambda q: hit(pick(q, 'me_axe', 'me_box', 'me_chassis'), int(q.integers(20)), 0.5, 0.3, q.uniform(0.8, 1.1))), 0, -7), (ground(r, 1.1), 0, -8))
        out.append(done(drive(y, 1.3), 3.5, 0.7, 45, [(80, 1), (400, 0), (3000, -1), (9000, -3)], env=(0.14, 0.34, -28)))
    return out


@sound(rate=80)
def crush_car():
    out = []
    for k in range(4):
        r = rng(f'crc{k}')
        n = secs(3.4)
        at = (3.4, 11.35, 23.1, 24.1)[k]
        y = stack(3.4, (take('me_chassis', at, 2.2, 0.9, 0.85), 0, 0), (take(('me_car1', 'me_car5', 'me_car10', 'me_car1')[k], (0.25, 0.1, 0, 0.6)[k], 1.8, 1.0, 0.85), 0.02, 0), (take('me_jol14', 3.35, 1.6, 0.7, (0.9, 0.8, 1.0, 0.75)[k]), 0.35, -3),
                  (take('gl_car', 0.1 + 0.4 * k, 1.6, 0.8), 0.12, -8), (take('me_groan', 1 + k, 2.0, 0.9, 1.3), 0.1, -7), (ground(r, 0.9), 0.02, -5))
        out.append(done(drive(y, 1.4), 3.5, 1.0, 38, [(70, 1), (400, 0), (3000, 0), (9000, -2)], env=(0.7, 0.55, -26)))
    return out


@sound(rate=80)
def break_glass():
    out = []
    panes = (('gl_pane', 0, None, 0.92), ('gl_window', 0, None, 0.85), ('gl_pane4', 0, None, 0.88), ('gl_hit2', 0, None, 0.85), ('gl_shards', 0, None, 0.8), ('gl_hit4', 0, None, 0.8))
    for k in range(6):
        r = rng(f'bgl{k}')
        a, b = panes[k], panes[(k + 2) % 6]
        y = stack(2.6, (take(a[0], a[1], a[2], 0.6, a[3]), 0, 0), (take(b[0], b[1], b[2], 0.6, b[3] * 0.85), 0.06 + 0.03 * k, -7), (take('gl_fall', 0, None, 0.5, 0.95), 0.25, -9),
                  (take('gl_crush', 1 + 2 * k, 0.9, 0.5), 0.35, -14), (hit('wd_thud', k, 0.4, 0.25, 1.1), 0, -9))
        out.append(done(y, 3, 0.7, 110, [(200, 2), (1500, 1), (4000, -1), (8000, -4), (14000, -8)], env=(0.14, 0.34, -24)))
    return out


@sound(rate=64)
def break_straw():
    out = []
    for k in range(4):
        r = rng(f'bst{k}')
        y = stack(1.6, (take('wd_leaf', 0, None, 0.5, r.uniform(0.75, 1.0)), 0, 0), (take('wd_twig', 0.35 * k, 1.0, 0.6, 0.85), 0.03, -6), (take('st_dirt', 0.05, 0.8, 0.5, 1.1), 0, -6))
        out.append(done(y, 3, 0.5, 60, [(100, 1), (3000, 0), (9000, -3)], env=(0.2, 0.3, -26)))
    return out


@sound(rate=64)
def bush_crush():
    out = []
    for k in range(5):
        r = rng(f'bus{k}')
        y = stack(1.8, (take('wd_twig', 0.4 * k, 1.1, 0.6, r.uniform(0.85, 1.05)), 0, 0), (take('wd_branch', 0, None, 0.3, r.uniform(0.75, 0.95)), 0.02 * k, -2), (take('wd_leaf', 0, None, 0.5, r.uniform(0.95, 1.2)), 0.04, -2), (take('wd_snap', 0.02, 0.4, 0.2, 0.9), 0.05, -9))
        out.append(done(y, 3, 0.6, 70, env=(0.5, 0.35, -26)))
    return out


@sound(rate=88)
def tree_fall():
    out = []
    plan = (('wd_tree1', 0.0, 9.3, 1.12), ('wd_tree3', 3.0, 9.0, 1.12), ('wd_tree1', 1.5, 7.6, 0.95), ('wd_tree3', 1.4, 9.4, 0.95), ('wd_tree2', 0.0, 4.5, 0.85))
    for k, (key, at, d, pitch) in enumerate(plan):
        r = rng(f'tre{k}')
        whole_fall = take(key, at, d, 2.0, pitch)
        land = {0: 5.7, 1: 4.7, 2: 5.9, 3: 6.9, 4: 2.7}[k]
        y = stack(len(whole_fall) / SR + 0.3, (whole_fall, 0, 0), (hit('wd_limb', 0, 1.6, 0.8, 0.6), 0.0, -4), (take('wd_snap', 0.55, 0.25, 0.1, 0.55), 0.0, -3), (take('wd_crack', 0.15, 1.0, 0.5, 0.65), 0.05, -6), (ground(r, 0.8), land, -2))
        out.append(done(drive(y, 1.25), 3.5, 1.5, 30))
    return out


@sound(rate=88)
def breach_out():
    """A tank through a wall: the push, the wall coming down over its back, stones off the armour."""
    out = []
    for k in range(4):
        r = rng(f'bro{k}')
        n = secs(5)
        hull = rain(r, n, 7, 0.2, 0.35, lambda q: hit(pick(q, 'me_fallrock', 'me_oil', 'me_axe'), int(q.integers(20)), 0.7, 0.4, q.uniform(0.5, 0.7)))
        y = stack(5, (take('st_wall', WALL[k] + 0.6, 3.4, 1.8, 0.9), 0.05, 0), (take(('st_bdes1', 'st_bdes2', 'st_rubble8', 'st_rglass')[k], 0, 2.6, 1.0, 0.75), 0, 0), (take('st_stream', 1.5 * k, 2.8, 1.4, 0.9), 0, 0),
                  (rain(r, n, 18, 0.05, 0.35, slab), 0, -2), (rain(r, n, 16, 0.3, 0.5, drop), 0, -7), (hull, 0, -8), (ground(r, 0.7), 0, 0), (trickle(r, 3, 0.4, 0.8, 0.9), 1.4, -15))
        out.append(done(drive(y, 1.6), 3, 1.4, 38, [(40, 2), (150, 1), (1000, 0), (8000, -1), (14000, -4)], env=(0.8, 0.8, -26)))
    return out


@sound(rate=72)
def breach_in():
    """The same from the crew's seats: the hull shoulders through, masonry drums on the roof."""
    out = []
    for k in range(4):
        r = rng(f'bri{k}')
        n = secs(4)
        shove = lp(stack(4, (take('st_stream', 1.2 * k, 2.6, 1.3, 0.75), 0, 0), (take('st_wall', WALL[k] + 0.6, 3.0, 1.5, 0.75), 0.05, 0), (ground(r, 0.6), 0, 2)), 420)
        roof = lp(rain(r, n, 20, 0.05, 0.4, lambda q: hit(pick(q, 'me_fallrock', 'me_oil', 'me_door'), int(q.integers(20)), 0.8, 0.5, q.uniform(0.42, 0.62))), 1500)
        grit = lp(take('st_rock8', 1.0 + k, 2.6, 1.2, 0.9), 1300)
        y = stack(4, (shove, 0, 1), (roof, 0, 0), (grit, 0.1, -7), (lp(take('me_drag', 5 + 6 * k, 2.2, 1.0, 0.6), 700), 0.05, -5))
        out.append(done(drive(y, 1.6), 3, 1.2, 38, env=(0.8, 0.8, -28)))
    return out



@sound(rate=72)
def hit_wood():
    out = []
    for k in range(6):
        r = rng(f'hwo{k}')
        first = (('wd_face', 2), ('wd_end', 0), ('wd_face', 8), ('wd_end', 6), ('wd_face', 14), ('wd_end', 11))[k]
        y = stack(0.7, (hit(first[0], first[1], 0.35, 0.2, r.uniform(1.0, 1.25)), 0, 0), (take('wd_snap', 0.55 + 0.012 * k, 0.12, 0.06, r.uniform(0.9, 1.1)), 0, -1), (take(('wd_hard', 'wd_soft')[k % 2], 0, 0.22, 0.12, r.uniform(1.0, 1.2)), 0, -5), (take('wd_crack', 0.18 + 0.07 * k, 0.3, 0.2, 1.1), 0.03, -10))
        out.append(done(y, 3, 0.2, 90))
    return out


@sound(rate=72)
def hit_brick():
    out = []
    for k in range(6):
        r = rng(f'hbr{k}')
        y = stack(0.9, (take(('bu_brick', 'bu_rock', 'st_hammer', 'bu_brick', 'st_brickd', 'bu_rock')[k], 0, 0.4, 0.25, r.uniform(0.82, 1.1)), 0, 0), (hit('st_b61', 0, 0.2, 0.12, r.uniform(1.0, 1.3)), 0, -2), (hit(pick(r, 'st_onst', 'st_smash'), k * 2 + 1, 0.4, 0.25, r.uniform(1.1, 1.4)), 0.07, -10), (take('st_pebbles', 0.5 * k, 0.5, 0.35, 1.1), 0.08, -13))
        out.append(done(y, 3, 0.25, 80))
    return out


@sound(rate=72)
def hit_sheet():
    out = []
    for k in range(6):
        r = rng(f'hsh{k}')
        y = stack(0.8, (hit('me_oil', k + 1, 0.5, 0.35, r.uniform(1.0, 1.35)), 0, 0), (hit('me_axe', k, 0.25, 0.18, r.uniform(1.1, 1.4)), 0, -4), (take('bu_metal', 0.05, 0.3, 0.2, r.uniform(0.9, 1.1)), 0, -5), (take('me_sheet20', 0.3 * k, 0.3, 0.2, 1.2), 0.03, -12))
        out.append(done(y, 3, 0.25, 90, [(200, 0), (3000, 0), (9000, -3)]))
    return out


@sound(rate=72)
def hit_glass():
    out = []
    for k in range(6):
        r = rng(f'hgl{k}')
        y = stack(1.2, (take(('gl_small', 'gl_wcrack', 'gl_bullet', 'gl_small', 'gl_shards', 'gl_wcrack')[k], 0, 0.6, 0.4, r.uniform(0.8, 0.98)), 0, 0), (take('gl_fall', 0.05 * k, 0.7, 0.4, r.uniform(1.0, 1.2)), 0.05, -9))
        out.append(done(y, 3, 0.35, 160, [(300, 2), (4000, 0), (9000, -5), (14000, -9)]))
    return out


@sound(rate=64)
def hit_snow():
    out = []
    for k in range(5):
        r = rng(f'hsn{k}')
        y = stack(0.7, (hit('st_multi', k * 2, 0.3, 0.2, r.uniform(0.9, 1.2)), 0, 0), (take('ic_snow', 0, None, 0.2, r.uniform(0.8, 1.0)), 0, -1), (take('st_dcol', 0.3 + 0.5 * k, 0.4, 0.3, 1.1), 0.02, -9))
        out.append(done(y, 3, 0.2, 60, [(100, 1), (1000, 0), (4000, -5), (10000, -12)]))
    return out



@sound(rate=64)
def svc_repair():
    """Ratchet and wrench runs, no two alike."""
    out = []
    for k in range(4):
        r = rng(f'srp{k}')
        y = np.zeros(secs(1.5))
        if k % 2:
            place(y, lp(cut('0964' if k == 1 else '0965', (2.4, 1.95)[k // 2], 0.62, 0.1), 3600), 0.0, 0.8)
            place(y, clunk(r, 340, 0.08, 0.4, 2000), 0.72, 1.0)
        else:
            for q, at in enumerate(((3.93, 4.65, 5.25), (6.89, 7.76, 8.41))[k // 2]):
                place(y, lp(cut('0795', at, 0.34, 0.06), 4200), 0.42 * q, 0.9)
        out.append(finish(eq(y, [(150, 2), (800, 1), (2500, 0), (5000, -7), (10000, -18)]), 2, 0.2))
    return out


@sound(rate=64)
def svc_arm():
    """Ammunition and bombs going up: chain hoist, then the shackle."""
    out = []
    for k in range(3):
        r = rng(f'sar{k}')
        n = secs(2.1)
        y = np.zeros(n)
        chain = rec('1133', 3.0 + 4.1 * k, 4.35 + 4.1 * k)
        chain = lp(chain, 3400) / peak(chain) * np.minimum(1, np.arange(len(chain)) / secs(0.05)) * np.clip((len(chain) - np.arange(len(chain))) / secs(0.12), 0, 1)
        place(y, repitch(chain, 0.85), 0, 0.42)
        place(y, clunk(r, 175 + 20 * k, 0.18, 0.5, 1700, 4), 1.55, 2.0)
        place(y, clunk(r, 420, 0.07, 0.3, 2400), 1.66, 0.8)
        out.append(finish(eq(y, [(150, 2), (800, 0), (2500, -1), (5000, -8), (10000, -20)]), 2, 0.2))
    return out


@sound(loop=True, rate=56)
def svc_fuel():
    """Fuel pump and a hose under pressure."""
    n = secs(5.0)
    r = rng('sfu')
    pump = loopify(hp(rec('0710', 3.0, 9.6), 50), n, secs(1.2))
    hose = noise(n, r, [(200, -12), (700, -2), (1600, 0), (3500, -6), (8000, -20)]) * (1 + 0.15 * wander(n, r, 2, 9))
    return [lmix((ceq(pump, [(60, 0), (400, 0), (1500, -5), (4000, -14), (9000, -28)]), 0), (hose, -9))]


@sound(rate=64)
def svc_done():
    """Crew chief slaps the side twice: go."""
    r = rng('sdo')
    y = np.zeros(secs(1.3))
    for q, at in enumerate((0.0, 0.19)):
        place(y, modal(secs(0.7), r, 150, 22, 0.6, 0.2, 0.7, -2.6, 3200, 1100), at, (0.85, 1)[q])
        place(y, burst(secs(0.3), r, (None, -2, 0, 0, -2, -5, -10, -16, None, None), (1, .1, .09, .07, .05, .04, .03, .02, 1, 1), 0.0006), at, 0.55)
    return [finish(lp(y, 3200), 2, 0.4)]



@sound(loop=True, stereo=True, rate=72)
def bomb_fall():
    """Riding down with a bomb: air tearing past the casing, the tail ring singing under it."""
    n = secs(5.0)
    t = np.arange(n) / SR

    def ch(c):
        r = rng(f'bfa{c}')
        rush = noise(n, r, [(45, -4), (110, 0), (300, 0), (800, -3), (2000, -9), (5000, -19), (12000, -36)]) * np.exp(0.2 * wander(n, r, 3, 17))
        ring = np.zeros(n)
        q = rng('bfr')
        for f, g in ((412, 1), (618, 0.45), (829, 0.22)):
            f = round(f * 5) / 5
            ring += g * np.sin(2 * np.pi * f * t + 1.6 * np.cumsum(wander(n, q, 1, 6)) / SR + c * 0.7) * (0.75 + 0.25 * np.sin(2 * np.pi * 11.4 * t))
        ring = loopify(np.concatenate([ring, ring[: secs(0.5)]]), n, secs(0.5))
        flutter = noise(n, r, [(120, -10), (330, 0), (700, -6), (2000, -24)]) * (0.6 + 0.4 * np.sin(2 * np.pi * 22.8 * t)) ** 2
        return lmix((rush, 0), (ring, -9), (flutter, -7))
    return [np.stack([ch(0), ch(1)], 1)]


@sound(rate=64)
def nuke_ground():
    """The ground carries the blow faster than the air: a tremor that grows until the front arrives."""
    n = secs(9.0)
    r = rng('nkg')
    t = np.arange(n) / SR
    y = noise(n, r, [(18, -4), (34, 2), (62, 1), (130, -5), (320, -16), (900, -36)]) * np.exp(0.35 * wander(n, r, 1.5, 9)) * np.clip(t / 7.5, 0, 1) ** 1.7 * np.clip((9 - t) / 0.7, 0, 1)
    loose = np.zeros(n)
    for _ in range(150):
        at = 9 * r.beta(3.0, 1.2)
        place(loose, modal(secs(0.12), r, r.uniform(300, 900), 6, 0.9, 0.05, 0.5, -3, 3000, 1500), min(at, 8.6), np.exp(r.normal(-0.6, 0.6)) * (at / 9) ** 2)
    return [finish(drive(mix(n, (y, 0), (loose, -16)), 1.4), 2, 0.7)]
