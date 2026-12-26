"""Puts the men together: heads, hands, clothes and gear as arrays of corners, fitted to each of the three builds."""
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import human as h
import parts as g
from kit import CLOTH, LEATHER, P, S

REF = 'hale'
OUTFITS = {
    'flyer': dict(top='jacket', hide=S(LEATHER, 0x49362a), legs=S(CLOTH, 0x6b6347), hands='bare'),
    'gunner': dict(top='blouse', hide=S(CLOTH, 0x5b6154), legs=S(CLOTH, 0x565c50), hands='bare'),
}


class Body:
    """One of the men, seated, with everything the clothes need to know about him."""
    def __init__(self, base, name):
        c = h.MEN[name]
        self.name, self.spec, self.base = name, c, base
        self.man = h.Man(base, c['shape'], c['tall'])
        self.pose = h.seated(self.man)
        self.v = self.pose.skin(self.man.v, self.man.w)
        self.w = base.w
        self.faces = [[a for a, _ in base.faces[f]] for f in base.groups['body']]

    def joint(self, n):
        return self.pose.p[h.AT[n]]


class Fit:
    """Carries points laid on the reference man over to another one, and tells which bones move them."""
    def __init__(self, ref, to):
        self.ref, self.to = ref, to
        used = np.unique(np.concatenate(ref.faces))
        self.a, self.b, self.w = ref.v[used], to.v[used], ref.w[used]
        head = self.w[:, [h.AT[n] for n in ('head', 'eye_l', 'eye_r', 'lid_l', 'lid_r')]].sum(1)
        self.rigid = head > .9
        self.bone = np.argmax(self.w, 1)
        from mathutils.kdtree import KDTree
        self.kd = KDTree(len(used))
        for i, p in enumerate(self.a):
            self.kd.insert(p, i)
        self.kd.balance()

    def move(self, v, near=24, reach=.03):
        out, w = np.empty_like(v), np.zeros((len(v), self.w.shape[1]))
        for i, p in enumerate(v):
            q = self.kd.find_n(Vector(p), near)
            ix, d = np.array([k for _, k, _ in q]), np.array([x for _, _, x in q])
            k = np.exp(-((d - d[0]) / reach) ** 2)
            k /= k.sum()
            out[i] = p + k @ (self.b[ix] - self.a[ix])
            w[i] = k @ self.w[ix]
        return out, w

    def stiff(self, v, bones, name):
        """A hard thing: moved and stretched as a whole with the part of the body it sits on."""
        m = self.w[:, [h.AT[b] for b in bones]].sum(1) > .8
        a, b = self.a[m], self.b[m]
        ca, cb = (a.min(0) + a.max(0)) / 2, (b.min(0) + b.max(0)) / 2
        k = (b.max(0) - b.min(0)) / (a.max(0) - a.min(0))
        w = np.zeros((len(v), self.w.shape[1]))
        w[:, h.AT[name]] = 1
        return (v - ca) * k + cb, w


def head_faces(body, cut=.575, back=.55):
    """The faces of head and neck, without the hollow of the mouth."""
    b, out = body.base, []
    kinds = body.w[:, [h.AT[n] for n in ('head', 'neck_01', 'eye_l', 'eye_r', 'lid_l', 'lid_r')]].sum(1)
    for f in b.groups['body']:
        q = b.faces[f]
        t = b.vt[[k for _, k in q]].mean(0)
        ok = kinds[[a for a, _ in q]].min() > .30 or body.v[[a for a, _ in q]][:, 1].min() > cut
        if ok and t[0] > .63 and t[1] > .145 and abs(body.v[q[0][0]][0]) < .13:
            out.append(q)
    return out


def hand_faces(body, s):
    b = body.base
    k = body.w[:, [i for i, n in enumerate(h.NAMES) if n.endswith('_' + s) and any(q in n for q in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1)
    k = k + body.w[:, h.AT[f'lowerarm_{s}']] * .5 * (np.linalg.norm(body.v - body.joint(f'hand_{s}'), axis=1) < .05)
    return [b.faces[f] for f in b.groups['body'] if k[[a for a, _ in b.faces[f]]].min() > .35]


def eyes(body):
    """Points, faces and texture corners of both eyeballs."""
    rows = [l.split() for l in open(h.LIB / 'eyes/low-poly.mhclo')]
    at = next(i for i, r in enumerate(rows) if r[:1] == ['verts']) + 1
    ix = [int(r[0]) for r in rows[at:] if len(r) == 1 and r[0].isdigit()]
    vt, f = [], []
    for r in (l.split() for l in open(h.LIB / 'eyes/low-poly.obj')):
        if r[:1] == ['vt']:
            vt.append((float(r[1]), float(r[2])))
        elif r[:1] == ['f']:
            f.append([tuple(int(x) - 1 for x in q.split('/')[:2]) for q in r[1:]])
    return ix, f, np.array(vt)


def tucked(v, body):
    """Trousers inside the boots."""
    v = v.copy()
    for s in 'lr':
        a, b = body.joint(f'calf_{s}'), body.joint(f'foot_{s}')
        d = (b - a) / np.linalg.norm(b - a)
        m = (v[:, 0] * (1 if s == 'l' else -1) > 0) & (v[:, 1] < b[1] + .26)
        k = np.clip((b[1] + .26 - v[m, 1]) / .07, 0, 1)
        c = a + ((v[m] - a) @ d)[:, None] * d
        r = v[m] - c
        l = np.linalg.norm(r, axis=1, keepdims=True)
        v[m] = c + r * (1 + (np.minimum(l, .043) / np.maximum(l, 1e-6) - 1) * k[:, None])
    return v


def reference(base, work):
    """Everything worn, laid out once on the reference man."""
    ref = Body(base, REF)
    skin = g.Skin(ref.v, ref.faces)
    head = dict(skin=g.Skin(ref.v, [[a for a, _ in q] for q in head_faces(ref)]), middle=np.array((0, .745, .005)), dy=0)
    wrists = {k: (ref.joint(f'hand_{s}'), g.unit(ref.joint(f'hand_{s}') - ref.joint(f'lowerarm_{s}'))) for k, s in ((1, 'l'), (-1, 'r'))}
    coat = {n: np.load(Path(work) / f'{n}.npz') for n in ('jacket', 'blouse', 'trousers')}
    soft = {n: g.Skin(z['v'], z['f'], 5) for n, z in coat.items()}
    ankle, knee = ref.joint('foot_l'), ref.joint('calf_l')
    a2 = g.flying_jacket(skin, soft['jacket'], wrists) + g.waistband(soft['jacket'], g.KNIT)
    under = g.raised_by(soft['jacket'], a2)
    b4 = g.life_vest(under)
    suit = g.flight_suit(skin, soft['blouse'], wrists)
    gear = {
        'helmet_a11': (g.leather_helmet(head), 'head'),
        'mask_a14': (g.oxygen_mask(head, soft['jacket']), None),
        'jacket_a2': (a2, None),
        'vest_b4': (b4, None),
        'harness': (g.harness(g.raised_by(under, b4)), None),
        'scarf': (g.scarf(skin, S(CLOTH, 0xa89d80), .570, .594, .0155), None),
        'boots_a6': (g.boots(ankle=ankle, knee=knee), None),
        'wrap': (g.wrap_jacket(skin, soft['blouse'], wrists), None),
        'scarf_grey': (g.scarf(skin, S(CLOTH, 0x4e5150), .574, .600, .0185), None),
        'boots_black': (g.boots(ankle=ankle, knee=knee, s=S(LEATHER, 0x1f1b18)), None),
    }
    cap = g.field_cap(head)
    gear['cap_m43'] = (cap, 'head')
    gear['headset'] = (g.headset(head, g.Skin(cap.v, cap.f)), 'head')
    gear['helmet_m40'] = (g.steel_helmet(head), 'head')
    gear |= {
        'helmet_m1': (g.pot_helmet(head), 'head'),
        'helmet_ru': (g.padded_helmet(head), 'head'),
        'helmet_jet': (g.jet_helmet(head), 'head'),
        'helmet_ah': (g.apache_helmet(head), 'head'),
        'mask_jet': (g.jet_mask(head), None),
        'jacket_us': (g.tanker_jacket(skin, soft['blouse'], wrists), None),
        'padded': (g.padded_jacket(skin, soft['blouse'], wrists), None),
        'suit': (suit, None),
        'vest_jet': (g.survival_vest(g.raised_by(soft['blouse'], suit)), None),
    }
    return ref, coat, gear


WORN = {
    'flyer': ['helmet_a11', 'mask_a14', 'jacket_a2', 'vest_b4', 'harness', 'scarf', 'boots_a6'],
    'gunner': ['cap_m43', 'headset', 'wrap', 'scarf_grey', 'boots_black'],
    'loader': ['helmet_m40', 'wrap', 'scarf_grey', 'boots_black'],
    'jet': ['helmet_jet', 'mask_jet', 'suit', 'vest_jet', 'scarf_grey', 'boots_black'],
    'apache': ['helmet_ah', 'suit', 'vest_jet', 'scarf_grey', 'boots_black'],
    'us': ['helmet_m1', 'jacket_us', 'scarf', 'boots_a6'],
    'ru': ['helmet_ru', 'padded', 'scarf_grey', 'boots_black'],
}
