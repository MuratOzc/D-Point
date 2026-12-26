"""Sheet mason_timber: 2.5 m long strips of boards, beams, burnt wood, painted slats, steel and end grain, one above the other. python art/props/walls/sheet_timber.py
The strips and where they lie are in STRIPS (metres from the lower edge); timber.json carries them to the models."""
import json

import numpy as np

import hf
from hf import look, smooth

STRIPS = [('grey0', 0.15), ('grey1', 0.15), ('grey2', 0.15), ('grey3', 0.15), ('brown0', 0.14), ('brown1', 0.14), ('beam0', 0.20), ('beam1', 0.20), ('char0', 0.20), ('tiles', 0.35), ('paint0', 0.12), ('paint1', 0.12), ('steel', 0.08), ('zinc', 0.05), ('ends', 0.30)]
f = hf.Field(2.5, 2.5, seed=41)
g = f.g
fine, mid = f.fbm(0.008, 1, 3), f.fbm(0.06, 2, 4)
h, col, rough, metal = np.zeros_like(f.x), np.zeros(f.x.shape + (3,)), np.full_like(f.x, 0.85), np.zeros_like(f.x)
grain = f.fbm(0.016, 3, 4, (14, 0.55))
check = f.fbm(0.03, 4, 3, (16, 0.4))
bow = f.fbm(0.35, 5, 3, (2, 0.6))
lots = np.stack([g.uniform(0, 2.5, 4600), g.uniform(0, 2.5, 4600)], -1)
joint = f.cells(lots, 0.8, (0.006 * mid, 0.004 * mid), 0.0012)[1]
at, spots = 0.0, {}
for i, (name, w) in enumerate(STRIPS):
    m = (f.y >= at) & (f.y < at + w)
    spots[name] = [at / f.H, w / f.H]
    x, y = f.x[m] + g.uniform(0, 5), f.y[m] - at
    e = np.minimum(y, w - y)
    off = g.uniform(0, 4)
    if name.startswith(('grey', 'brown', 'beam', 'char')):
        src = {'g': 'boards_grey', 'b': 'beam_old', 'c': 'beam_dark'}[name[0]]
        src = 'RawWood' if name.startswith('brown') else src
        c, r = look(src, y * 1.0 + off, x * (0.93, -0.81, 1.07)[i % 3], 0.9)
        lum = c.mean(-1) / c.mean()
        deep = smooth(0.75, 1.15, check[m] + 0.25 * bow[m]) * (1.0 if name[1] != 'r' else 0.6)
        hh = 0.0011 * grain[m] + 0.0016 * np.clip(lum - 1, -1, 1) - 0.0065 * deep - 0.004 * (1 - smooth(0, 0.007, e)) ** 2
        base = {'grey': (0.190, 0.178, 0.158), 'brow': (0.200, 0.142, 0.088), 'beam': (0.120, 0.094, 0.067), 'char': (0.021, 0.019, 0.018)}[name[:4]]
        cc = np.array(base) * g.uniform(0.85, 1.15) * (0.30 + 0.70 * lum[:, None]) * (1 + 0.16 * mid[m] + 0.14 * grain[m])[:, None] * (1 - 0.7 * deep)[:, None]
        cc = cc * (1 + 0.35 * (1 - smooth(0.002, 0.012, e)))[:, None]
        if name.startswith('grey'):
            wm = smooth(0.35, 0.95, mid[m] + 0.6 * bow[m])[:, None] * 0.35
            cc = cc * (1 - wm) + np.array([0.10, 0.105, 0.055]) * wm
            for _ in range(5):
                px, py = g.uniform(0, 2.5), g.choice([0.03, w - 0.03])
                q = np.hypot(f.x[m] - px, y - py)
                run = np.exp(-(np.abs(f.x[m] - px) / 0.05) ** 1.0) * np.exp(-(np.abs(y - py) / 0.05) ** 2) * 0.5
                cc = cc * (1 - run[:, None] * np.array([0.35, 0.55, 0.7]))
                cc = np.where((q < 0.004)[:, None], np.array([0.05, 0.035, 0.028]), cc)
                hh = hh - 0.002 * (q < 0.0045)
        if name.startswith('char'):
            crackle = (1 - smooth(0.0008, 0.0042, joint[m])) * smooth(-0.9, 0.1, mid[m])
            hh = hh - 0.006 * crackle + 0.002 * mid[m]
            ash = smooth(0.35, 0.9, mid[m] + 0.5 * bow[m])[:, None] * 0.5
            cc = cc * (1 - 0.5 * crackle[:, None]) * (1 - ash) + np.array([0.13, 0.125, 0.12]) * ash
            rough[m] = 0.78
        else:
            rough[m] = np.clip(0.84 + 0.1 * grain[m], 0.6, 1)
    elif name.startswith('paint'):
        c, _ = look('boards_grey', y + off, x * 0.93, 0.9)
        lum = c.mean(-1) / c.mean()
        wood = np.array([0.185, 0.165, 0.135]) * (0.3 + 0.7 * lum[:, None])
        keep = smooth(0.0, 0.05, 0.42 + 0.55 * f.fbm(0.05, 60 + i, 5, (3, 0.7))[m] - 0.35 * np.clip(check[m], 0, 1) + 0.25 * bow[m] - 0.4 * (1 - smooth(0, 0.012, e)))
        hh = 0.0010 * grain[m] + 0.0011 * keep - 0.003 * (1 - smooth(0, 0.006, e)) ** 2
        cc = wood * (1 - keep[:, None]) + np.array([0.60, 0.585, 0.54]) * (1 - 0.22 * smooth(0, 1, mid[m] + 0.3))[:, None] * keep[:, None]
        rough[m] = 0.80 - 0.18 * keep
    elif name == 'tiles':
        n = 12
        k = (f.x[m] / f.L * n).astype(int) % n
        a = np.mod(f.x[m] / f.L * n, 1) - 0.5
        lean = g.uniform(-0.03, 0.03, n)[k] * (y / w - 0.5)
        a = a + lean
        up = np.sqrt(np.clip(1 - (a / 0.36) ** 2, 0, 1))
        hh = 0.045 * up - 0.018 * (1 - np.clip(np.abs(a) - 0.36, 0, 1) * 5) * (np.abs(a) > 0.36) - 0.010 * y / w + 0.0011 * grain[m] + 0.0015 * mid[m]
        under = (np.abs(a) < 0.27) * (y < 0.030 * np.sqrt(np.clip(1 - (a / 0.27) ** 2, 0, 1)))
        c, _ = look('tile', f.x[m], y + off, 0.7)
        cc = np.array([0.270, 0.122, 0.068]) * (0.4 + 0.6 * c.mean(-1)[:, None] / c.mean()) * g.uniform(0.62, 1.25, (n, 1))[k] * (1 + 0.2 * mid[m])[:, None]
        old = smooth(0.1, 0.9, mid[m] + 0.5 * bow[m] + 0.3 * fine[m])[:, None] * 0.55
        cc = cc * (1 - old) + np.array([0.20, 0.185, 0.145]) * old
        cc = cc * (1 - 0.72 * (np.abs(a) > 0.37))[:, None] * (1 - 0.9 * under)[:, None]
        rough[m] = 0.88
    elif name in ('steel', 'zinc'):
        c, r = look('iron' if name == 'steel' else 'sheet_galv', x, y + off, 0.6)
        hh = 0.0006 * mid[m] + 0.0004 * fine[m]
        cc = (np.array([0.115, 0.062, 0.040]) if name == 'steel' else np.array([0.24, 0.245, 0.24])) * (0.4 + 0.6 * c.mean(-1)[:, None] / c.mean()) * (1 + 0.25 * mid[m] + 0.2 * fine[m])[:, None]
        rough[m], metal[m] = (0.82, 0.25) if name == 'steel' else (0.55, 0.7)
    else:
        n = 8
        k = np.minimum((f.x[m] / f.L * n).astype(int), n - 1)
        cx = (k + 0.5) * f.L / n + g.uniform(-0.06, 0.06, n)[k]
        cy = g.uniform(0.05, 0.25, n)[k]
        dd = np.hypot(f.x[m] - cx, y - cy) + 0.010 * mid[m]
        rings = 0.5 + 0.5 * np.sin(dd / 0.0052 * 6.283 + 2 * np.sin(k))
        split = np.zeros_like(dd)
        for a, reach in zip(g.uniform(0, 6.283, (5, n)), g.uniform(0.05, 0.16, (5, n))):
            u, v = (f.x[m] - cx) * np.cos(a[k]) + (y - cy) * np.sin(a[k]), (y - cy) * np.cos(a[k]) - (f.x[m] - cx) * np.sin(a[k])
            split = np.maximum(split, (1 - smooth(0.0006, 0.0028, np.abs(v + 0.004 * mid[m]) + 0.0012 * smooth(0.6, 1, u / reach[k]))) * (u > 0.006) * (u < reach[k]))
        burnt = (k >= 5)
        hh = 0.0012 * rings - 0.010 * split + 0.0015 * mid[m]
        base = np.where(burnt[:, None], np.array([0.022, 0.020, 0.019]), np.where((k % 2 == 0)[:, None], np.array([0.155, 0.135, 0.108]), np.array([0.22, 0.155, 0.095])))
        cc = base * (0.65 + 0.35 * rings + 0.15 * fine[m])[:, None] * (1 - 0.75 * split)[:, None]
    h[m], col[m] = hh, cc
    at += w
out = f.occlusion(h, 0.02)
hf.write('mason_timber', f, h, np.clip(col, 0, 1), np.clip(rough, 0, 1), metal, out, strength=1.3)
(hf.RAW / 'timber.json').write_text(json.dumps(spots))
hf.shade('mason_timber', hf.RAW.parent / 'look' / 'mason_timber.jpg')
