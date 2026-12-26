"""Skin of the crew: one 1024 sheet for each man with head, hands and eyes; brows, hair and beard are painted on by place on the head.
python art/crew/faces.py [folder for a preview]     python art/crew/faces.py folds <folder of men.py>  packs the baked folds"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
from scipy.interpolate import LinearNDInterpolator

sys.path.insert(0, str(Path(__file__).parent))
import human as h

OUT = h.LIB.parents[2] / '..' / 'public/assets/men'
N = 1024
HEAD = ((.630, .145, 1.0, .825), (0, 0, .55, 1))
HANDS = ((.36, 0, .77, .205), (.55, 0, 1, .225))
EYES = ((0, 0, 1, 1), (.56, .26, .80, .50))
LOOKS = {
    'hale': dict(hair=(58, 40, 27), brow='eyebrow009', beard=.30, brow_k=.9),
    'brandt': dict(hair=(38, 29, 23), brow='eyebrow008', beard=.75, brow_k=1., iris=.42),
    'veit': dict(hair=(112, 82, 50), brow='eyebrow001', beard=.15, brow_k=.8),
}


def onto(uv, box):
    (a, b, c, d), (x0, y0, x1, y1) = box
    uv = np.asarray(uv, float)
    return np.stack([x0 + (uv[..., 0] - a) / (c - a) * (x1 - x0), y0 + (uv[..., 1] - b) / (d - b) * (y1 - y0)], -1)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def paste(sheet, src, box):
    (a, b, c, d), (x0, y0, x1, y1) = box
    w, t = src.size
    part = src.crop((round(a * w), round((1 - d) * t), round(c * w), round((1 - b) * t))).resize((round((x1 - x0) * N), round((y1 - y0) * N)), Image.LANCZOS)
    sheet.paste(part, (round(x0 * N), round((1 - y1) * N)))


def brows(base, name):
    """The hair of the brows as an alpha picture on the sheet."""
    rows = [l.split() for l in open(h.LIB / f'brows/{name}.mhclo')]
    at = next(i for i, r in enumerate(rows) if r[:1] == ['verts']) + 1
    uv_of = {}
    for f in base.groups['body']:
        for a, t in base.faces[f]:
            if base.vt[t][0] > .63 and base.vt[t][1] > .145:
                uv_of[a] = base.vt[t]
    place = []
    for r in rows[at:]:
        if len(r) >= 6:
            ix, w = [int(x) for x in r[:3]], np.array([float(x) for x in r[3:6]])
            place.append(sum(uv_of[i] * k for i, k in zip(ix, w)) / w.sum())
        elif len(r) == 1 and r[0].isdigit():
            place.append(uv_of[int(r[0])])
        elif r:
            break
    vt, tri = [], []
    for r in (l.split() for l in open(h.LIB / f'brows/{name}.obj')):
        if r[:1] == ['vt']:
            vt.append((float(r[1]), float(r[2])))
        elif r[:1] == ['f']:
            q = [tuple(int(x) - 1 for x in c.split('/')[:2]) for c in r[1:]]
            tri += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    pic = Image.open(h.LIB / f'brows/{name}.png').convert('RGBA')
    src = np.asarray(pic, float)[..., 3] / 255
    out = np.zeros((N, N))
    for t in tri:
        d = onto([place[a] for a, _ in t], HEAD) * (N, -N) + (0, N)
        s = np.array([vt[b] for _, b in t]) * (src.shape[1], -src.shape[0]) + (0, src.shape[0])
        lo, hi = np.floor(d.min(0)).astype(int) - 1, np.ceil(d.max(0)).astype(int) + 2
        lo, hi = np.clip(lo, 0, N), np.clip(hi, 0, N)
        y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]] + .5
        m = np.array([d[1] - d[0], d[2] - d[0]]).T
        if x.size == 0 or abs(np.linalg.det(m)) < 1e-9:
            continue
        k = np.einsum('ij,jhw->ihw', np.linalg.inv(m), np.stack([x - d[0, 0], y - d[0, 1]]))
        inside = (k[0] > -.01) & (k[1] > -.01) & (k.sum(0) < 1.01)
        p = s[0][:, None, None] + (s[1] - s[0])[:, None, None] * k[0] + (s[2] - s[0])[:, None, None] * k[1]
        a = nd.map_coordinates(nd.gaussian_filter(src, .8), [p[1], p[0]], order=1, mode='nearest')
        view = out[lo[1]:hi[1], lo[0]:hi[0]]
        view[inside] = np.maximum(view[inside], a[inside])
    return out


def make(base, name):
    spec, look = h.MEN[name], LOOKS[name]
    man = h.Man(base, spec['shape'], spec['tall'])
    skin = Image.open(h.LIB / f"skins/{spec['skin']}.png").convert('RGB')
    sheet = Image.new('RGB', (N, N), (205, 160, 130))
    for box in (HEAD, HANDS):
        paste(sheet, skin, box)
    paste(sheet, Image.open(h.LIB / f"eyes/{spec['eyes']}.png").convert('RGB'), EYES)
    c = np.asarray(sheet, float) / 255
    pts, at = [], []
    for f in base.groups['body']:
        for a, t in base.faces[f]:
            if base.vt[t][0] > .63 and base.vt[t][1] > .145:
                pts.append(onto(base.vt[t], HEAD))
                at.append(man.v[a])
    pts, ix = np.unique(np.round(np.array(pts), 6), axis=0, return_index=True)
    eye, nose = man.j[h.AT['eye_l']], man.v[base.verts('body')]
    y, x = np.mgrid[0:N, 0:round(.55 * N)]
    q = LinearNDInterpolator(pts, np.array(at)[ix])((x + .5) / N, 1 - (y + .5) / N)
    known = np.isfinite(q[..., 0])
    fill = nd.distance_transform_edt(~known, return_distances=False, return_indices=True)
    q = q[tuple(fill)]
    e = q - (0, eye[1], 0)
    front, up, side = e[..., 2] - eye[2], e[..., 1], np.abs(e[..., 0])
    rng = np.random.default_rng(sum(map(ord, name)))
    grain = lambda s: (lambda g: (g - g.mean()) / g.std())(nd.gaussian_filter(rng.standard_normal(up.shape), s))
    fine, strand, cloud = grain(.6), grain((.7, 3.2)), grain(14)
    line = .078 - .060 * smooth(side, .045, .064) + .05 * smooth(front, -.052, -.034) + .0011 * grain(5)
    back = smooth(front, -.060, -.085)
    hair = smooth(up, line - .006, line + .010) * (1 - back) + back * smooth(up, -.085, -.055)
    burns = smooth(front, -.045, -.058) * smooth(up, -.030, -.012) * (side > .05)
    hair = np.clip(np.maximum(hair, burns) + .20 * fine * (hair > .04) * (hair < .96), 0, 1)
    f = c[:, :x.shape[1]].copy()
    lum = f.mean(-1, keepdims=True)
    warm = smooth(up, -.012, -.03) * smooth(up, -.075, -.045) * smooth(side, .014, .034) * smooth(front, -.05, -.015)
    f *= 1 + np.array((.018, -.022, -.028)) * warm[..., None] * (1 + .3 * cloud[..., None])
    f *= np.array((.86, .850, .815)) * (1 + .018 * fine[..., None] + .022 * cloud[..., None])
    jaw = np.clip(smooth(up, -.045, -.062) + smooth(side, .046, .058) * smooth(up, -.02, -.05), 0, 1) * smooth(up, -.150, -.115) * smooth(front, -.075, -.045)
    lips = smooth(lum[..., 0] * 0 + (f[..., 0] - f[..., 1]) / (f[..., 0] + 1e-3), .42, .52)
    beard = look['beard'] * jaw * (1 - lips)
    dark = np.array(look['hair']) / 255
    f = f * (1 - beard[..., None] * (.26 + .12 * np.clip(fine, -1, 2))[..., None]) + beard[..., None] * .05 * np.array((.40, .43, .46))
    f *= np.array((1 - .10 * lips, 1 - .02 * lips, 1 - .03 * lips)).transpose(1, 2, 0)
    colour = dark * (1 + .17 * strand + .10 * fine)[..., None]
    f = f * (1 - .93 * hair[..., None]) + np.clip(colour, .01, 1) * .93 * hair[..., None]
    b = brows(base, look['brow'])[:, :x.shape[1]] * look['brow_k']
    f = f * (1 - b[..., None]) + dark * .85 * b[..., None]
    d = np.min([np.linalg.norm(q - man.j[h.AT[f'eye_{s}']], axis=-1) for s in 'lr'], 0)
    ball = np.linalg.norm(man.v[base.verts('helper-l-eye')] - eye, axis=1).max()
    lash = smooth(d, ball + .0034, ball + .0008) * smooth(front, .004, .008)
    lash *= np.where(up > -.001, 1, .45)
    f *= 1 - .74 * lash[..., None]
    c[:, :x.shape[1]] = np.clip(f, 0, 1)
    hx = c[round((1 - HANDS[1][3]) * N):, x.shape[1]:]
    hx *= np.array((.86, .835, .79)) * (1 + .03 * nd.gaussian_filter(rng.standard_normal(hx.shape[:2]), 1.2) / .24)[..., None]
    rough = np.full((N, N), .56)
    r = .56 - .10 * smooth(up, .02, .05) * smooth(front, -.03, .0) - .12 * smooth(front, .012, .024) * smooth(side, .02, .010) - .14 * lips
    rough[:, :x.shape[1]] = r + .16 * hair + .08 * beard + .03 * fine
    (x0, y0, x1, y1) = EYES[1]
    ey = (slice(round((1 - y1) * N), round((1 - y0) * N)), slice(round(x0 * N), round(x1 * N)))
    rough[ey] = .10
    grey = c[ey].mean(-1, keepdims=True)
    c[ey] = (grey + (c[ey] - grey) * look.get('iris', .8)) * .84
    out = Image.fromarray(np.round(np.dstack([np.clip(c, 0, 1), np.clip(rough, .05, 1)]) * 255).astype(np.uint8), 'RGBA')
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / f'face_{name}.webp', quality=78, alpha_quality=60, method=6, exact=True)
    return out


if __name__ == '__main__':
    if sys.argv[1:2] == ['folds']:
        for f in Path(sys.argv[2]).glob('form_*.npy'):
            Image.fromarray(np.round(np.load(f) * 255).astype(np.uint8), 'RGBA').save(OUT / f'{f.stem}.webp', quality=62, alpha_quality=60, method=6, exact=True)
        raise SystemExit
    base = h.Base()
    done = [make(base, n) for n in h.MEN]
    if len(sys.argv) > 1:
        w = Image.new('RGB', (N * 3, N))
        for i, p in enumerate(done):
            w.paste(p.convert('RGB'), (i * N, 0))
        w.resize((1800, 600)).save(Path(sys.argv[1]) / 'faces.jpg')
