"""Bodies of the crew: MakeHuman's base mesh and targets (CC0), measured, posed and weighted with numpy alone. Frame of the game: x left, y up, z ahead, metres, hips at the origin."""
import gzip
import json
from pathlib import Path

import numpy as np

LIB = Path(__file__).resolve().parents[1] / '_work/library/makehuman'
YOUNG, OLD = 'macrodetails/caucasian-male-young', 'macrodetails/caucasian-male-old'


def build(muscle, weight, age):
    """Shares of the whole-body targets. `muscle` and `weight` run from -1 to 1, `age` from 0 (25) to 1 (90)."""
    out = {YOUNG: 1 - age, OLD: age}
    for m, ms in (('averagemuscle', 1 - abs(muscle)), ('maxmuscle' if muscle > 0 else 'minmuscle', abs(muscle))):
        for w, ws in (('averageweight', 1 - abs(weight)), ('maxweight' if weight > 0 else 'minweight', abs(weight))):
            for a, s in (('young', 1 - age), ('old', age)):
                if ms * ws * s > 0:
                    out[f'macrodetails/universal-male-{a}-{m}-{w}'] = ms * ws * s
    return out


def both(**k):
    """The same change on both sides of the face; `_` stands for `-`, `__` for the folder."""
    out = {}
    for name, v in k.items():
        folder, t = name.split('__')
        for s in 'lr':
            out[f'{folder}/{s}-{t.replace("_", "-")}'] = v
    return out


MEN = {
    'hale': dict(skin='young_lightskinned_male_diffuse', eyes='grey_eye', tall=1.79, shape=build(.35, -.1, .06) | both(
        cheek__cheek_bones_incr=.35, cheek__cheek_volume_decr=.3, eyes__eye_height2_decr=.35, eyes__eye_bag_in=.2, ears__ear_scale_decr=.2) | {
        'head/head-oval': .5, 'chin/chin-prominent-incr': .35, 'chin/chin-width-incr': .25, 'nose/nose-hump-incr': .25, 'nose/nose-scale-vert-incr': .15,
        'mouth/mouth-upperlip-height-decr': .35, 'mouth/mouth-scale-horiz-incr': .2, 'head/head-fat-decr': .25}),
    'brandt': dict(skin='middleage_lightskinned_male_diffuse', eyes='brown_eye', tall=1.74, shape=build(.45, .38, .2) | both(
        cheek__cheek_volume_incr=.3, eyes__eye_eyefold_down=.4, eyes__eye_bag_incr=.45, eyes__eye_trans_in=.15, ears__ear_scale_incr=.35, ears__ear_wing_incr=.3) | {
        'head/head-square': .3, 'chin/chin-width-incr': .7, 'chin/chin-cleft-incr': .5, 'nose/nose-scale-horiz-incr': .55, 'nose/nose-point-width-incr': .5, 'nose/nose-base-down': .3,
        'mouth/mouth-scale-horiz-incr': .3, 'mouth/mouth-lowerlip-height-decr': .25, 'neck/neck-scale-horiz-incr': .35, 'forehead/forehead-scale-vert-decr': .2}),
    'veit': dict(skin='young_lightskinned_male_diffuse2', eyes='brownlight_eye', tall=1.83, shape=build(-.1, -.4, .03) | both(
        cheek__cheek_inner_decr=.4, cheek__cheek_volume_decr=.55, eyes__eye_scale_incr=.15, ears__ear_wing_incr=.75, ears__ear_scale_incr=.4) | {
        'head/head-rectangular': .3, 'head/head-scale-vert-incr': .2, 'head/head-scale-horiz-decr': .3, 'chin/chin-height-incr': .4, 'chin/chin-triangle': .35, 'nose/nose-scale-depth-incr': .45, 'nose/nose-width1-decr': .35,
        'nose/nose-point-down': .25, 'mouth/mouth-lowerlip-volume-incr': .3, 'neck/neck-scale-vert-incr': .2, 'neck/neck-scale-horiz-decr': .2}),
}
BONES = [('pelvis', None, 'joint-pelvis'), ('spine_01', 'pelvis', 'joint-spine-4'), ('spine_02', 'spine_01', 'joint-spine-3'), ('spine_03', 'spine_02', 'joint-spine-2'), ('neck_01', 'spine_03', 'joint-neck'), ('head', 'neck_01', 'joint-head')]
for s, side in (('l', 'l'), ('r', 'r')):
    BONES += [(f'clavicle_{s}', 'spine_03', f'joint-{s}-clavicle'), (f'upperarm_{s}', f'clavicle_{s}', f'joint-{s}-shoulder'), (f'lowerarm_{s}', f'upperarm_{s}', f'joint-{s}-elbow'), (f'hand_{s}', f'lowerarm_{s}', f'joint-{s}-hand')]
    for n, f in (('thumb', 1), ('index', 2), ('middle', 3), ('ring', 4), ('pinky', 5)):
        BONES += [(f'{n}_0{k}_{s}', f'{n}_0{k - 1}_{s}' if k > 1 else f'hand_{s}', f'joint-{s}-finger-{f}-{k}') for k in (1, 2, 3)]
    BONES += [(f'thigh_{s}', 'pelvis', f'joint-{s}-upper-leg'), (f'calf_{s}', f'thigh_{s}', f'joint-{s}-knee'), (f'foot_{s}', f'calf_{s}', f'joint-{s}-ankle'), (f'ball_{s}', f'foot_{s}', f'joint-{s}-foot-1')]
    BONES += [(f'eye_{s}', 'head', f'joint-{s}-eye'), (f'lid_{s}', 'head', f'joint-{s}-eye')]
NAMES = [b[0] for b in BONES]
AT = {n: i for i, n in enumerate(NAMES)}
UP = [AT[p] if p else -1 for _, p, _ in BONES]


class Base:
    def __init__(self):
        v, vt, self.faces, self.groups, g = [], [], [], {}, None
        for line in open(LIB / 'base.obj'):
            q = line.split()
            if not q:
                continue
            if q[0] == 'v':
                v.append([float(x) for x in q[1:4]])
            elif q[0] == 'vt':
                vt.append([float(x) for x in q[1:3]])
            elif q[0] == 'g':
                g = q[1]
            elif q[0] == 'f':
                self.groups.setdefault(g, []).append(len(self.faces))
                self.faces.append([(int(p.split('/')[0]) - 1, int(p.split('/')[1]) - 1) for p in q[1:]])
        self.v, self.vt = np.array(v), np.array(vt)
        n = len(self.v)
        self.w = np.zeros((n, len(NAMES)))
        for name, rows in json.loads((LIB / 'weights.game_engine.json').read_text())['weights'].items():
            if name in AT and rows:
                a = np.array(rows)
                self.w[a[:, 0].astype(int), AT[name]] += a[:, 1]
        face = json.loads((LIB / 'weights.default.json').read_text())['weights']
        for s, S in (('l', 'L'), ('r', 'R')):
            for bone, src in ((f'lid_{s}', f'orbicularis03.{S}'), (f'eye_{s}', f'eye.{S}')):
                a = np.array(face[src])
                i, k = a[:, 0].astype(int), a[:, 1][:, None]
                self.w[i] *= 1 - k
                self.w[i, AT[bone]] += k[:, 0]
        self.w /= np.maximum(self.w.sum(1, keepdims=True), 1e-9)

    def verts(self, group):
        return np.array(sorted({a for f in self.groups[group] for a, _ in self.faces[f]}))


def target(name):
    a = np.array([[float(x) for x in l.split()] for l in gzip.open(LIB / 'targets' / f'{name}.target.gz', 'rt') if l.strip() and l[0] != '#']).reshape(-1, 4)
    return a[:, 0].astype(int), a[:, 1:]


class Man:
    """One man standing with his arms out: `v` for all vertices of the base mesh, `j` for the joints."""
    def __init__(self, base, shape, tall):
        v = base.v.copy()
        for name, k in shape.items():
            i, d = target(name)
            v[i] += d * k
        body = v[base.verts('body')]
        self.scale = tall / (body[:, 1].max() - body[:, 1].min())
        v *= self.scale
        joint = lambda c: v[base.verts(c)].mean(0)
        self.j = np.array([joint(c) for _, _, c in BONES])
        self.hip = (joint('joint-l-upper-leg') + joint('joint-r-upper-leg')) / 2
        self.v, self.j, self.w = v - self.hip, self.j - self.hip, base.w


def about(axis, a):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis)
    c, s = np.cos(a), np.sin(a)
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + s * k + (1 - c) * k @ k


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    ax, c = np.cross(a, b), a @ b
    return np.eye(3) if np.linalg.norm(ax) < 1e-9 else about(ax, np.arctan2(np.linalg.norm(ax), c))


def slerp(r, t):
    a = np.arccos(np.clip((np.trace(r) - 1) / 2, -1, 1))
    if a < 1e-6:
        return np.eye(3)
    return about([r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1]], a * t)


def bend(a, to, l1, l2, hint):
    d = to - a
    l = min(np.linalg.norm(d), (l1 + l2) * .998)
    d = d / np.linalg.norm(d)
    x = (l1 * l1 - l2 * l2 + l * l) / (2 * l)
    side = hint - d * (hint @ d)
    return a + d * x + side / np.linalg.norm(side) * np.sqrt(max(0, l1 * l1 - x * x)), a + d * l


class Pose:
    """World rotations of the bones against the standing man, then their joints."""
    def __init__(self, man):
        self.man, self.r, self.p = man, [np.eye(3) for _ in NAMES], man.j.copy()

    def turn(self, bone, r):
        """Turns a bone and everything on it, about its joint, by a rotation in the frame of the man."""
        k = AT[bone]
        for i in range(len(NAMES)):
            q = i
            while q != -1 and q != k:
                q = UP[q]
            if q == k:
                self.r[i] = r @ self.r[i]
                self.p[i] = self.p[k] + r @ (self.p[i] - self.p[k])

    def reach(self, side, hand, hint, upper='upperarm', lower='lowerarm', end='hand'):
        a, b, c = (AT[f'{n}_{side}'] for n in (upper, lower, end))
        l1, l2 = np.linalg.norm(self.p[b] - self.p[a]), np.linalg.norm(self.p[c] - self.p[b])
        mid, tip = bend(self.p[a], np.array(hand, float), l1, l2, np.array(hint, float))
        self.turn(f'{upper}_{side}', between(self.p[b] - self.p[a], mid - self.p[a]))
        self.turn(f'{lower}_{side}', between(self.p[c] - self.p[b], tip - self.p[b]))

    def share(self, t):
        """The way to this pose: every joint turned by the share `t` of its own angle."""
        out = Pose(self.man)
        for i, n in enumerate(NAMES):
            up = UP[i]
            own = self.r[up].T @ self.r[i] if up >= 0 else self.r[i]
            base = out.r[up] if up >= 0 else np.eye(3)
            out.r[i] = base @ slerp(own, t)
            out.p[i] = out.p[up] + base @ (self.man.j[i] - self.man.j[up]) if up >= 0 else self.man.j[i]
        return out

    def skin(self, v, w):
        out = np.zeros_like(v)
        for i in range(len(NAMES)):
            k = w[:, i]
            m = k > 0
            if m.any():
                out[m] += k[m, None] * ((v[m] - self.man.j[i]) @ self.r[i].T + self.p[i])
        return out


def palm(pose, s):
    """Directions of a hand: along the fingers, out of the palm."""
    a, i, m, p = (pose.p[AT[f'{n}_{s}']] for n in ('hand', 'index_01', 'middle_01', 'pinky_01'))
    d = m - a
    n = np.cross(p - a, i - a) * (1 if s == 'l' else -1)
    n = n - d * (n @ d) / (d @ d)
    return d / np.linalg.norm(d), n / np.linalg.norm(n)


def frame(d, n):
    d = np.array(d, float) / np.linalg.norm(d)
    n = np.array(n, float) - d * (np.array(n, float) @ d)
    n /= np.linalg.norm(n)
    return np.stack([d, n, np.cross(d, n)], 1)


def hold(pose, s, along, out, curl=(.55, .95, .6), thumb=(.35, .35, .3), across=.5):
    """Turns the hand so that the fingers point `along` and the palm looks `out`, half of the twist taken by the forearm, then bends the fingers."""
    k = AT[f'hand_{s}']
    r = frame(along, out) @ frame(*palm(pose, s)).T
    ax = pose.p[k] - pose.p[AT[f'lowerarm_{s}']]
    ax /= np.linalg.norm(ax)
    want = np.array([r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1]]) / 2
    pose.turn(f'lowerarm_{s}', about(ax, np.clip(np.arcsin(np.clip(want @ ax, -1, 1)), -1.2, 1.2) * .5))
    pose.turn(f'hand_{s}', frame(along, out) @ frame(*palm(pose, s)).T)
    d, n = palm(pose, s)
    ax = np.cross(d, n)
    for f, more in (('index', .92), ('middle', 1), ('ring', 1.05), ('pinky', 1.1)):
        for q in (1, 2, 3):
            pose.turn(f'{f}_0{q}_{s}', about(ax, curl[q - 1] * more))
    t = pose.p[AT[f'thumb_02_{s}']] - pose.p[AT[f'thumb_01_{s}']]
    pose.turn(f'thumb_01_{s}', about(np.cross(t, n * .8 + d * .2), across))
    for q in (1, 2, 3):
        t = pose.p[AT[f'thumb_0{min(q + 1, 3)}_{s}']] - pose.p[AT[f'thumb_0{min(q, 2)}_{s}']]
        side = pose.p[AT[f'middle_02_{s}']] - pose.p[AT[f'thumb_01_{s}']]
        pose.turn(f'thumb_0{q}_{s}', about(np.cross(t, side), thumb[q - 1]))


def seated(man, lean=-.12):
    """The pose the clothes are made in: seated, both hands before the body as on a wheel."""
    p = Pose(man)
    p.turn('pelvis', about((1, 0, 0), lean))
    p.p += -(p.p[AT['thigh_l']] + p.p[AT['thigh_r']]) / 2
    p.turn('spine_02', about((1, 0, 0), .10))
    p.turn('neck_01', about((1, 0, 0), .06))
    p.turn('head', about((1, 0, 0), -.04))
    for s, x in (('l', 1), ('r', -1)):
        p.turn(f'clavicle_{s}', about((0, 1, 0), -.10 * x))
        p.reach(s, (.135 * x, -.36, .52), (.12 * x, 1, .5), 'thigh', 'calf', 'foot')
        p.turn(f'foot_{s}', p.r[AT[f'foot_{s}']].T)
        p.reach(s, (.19 * x, .25, .37), (.75 * x, -1, -.25))
        hold(p, s, (-.12 * x, .12, 1), (-x, 0, .1))
    return p
