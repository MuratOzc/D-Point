"""Packs the simulated sets into the game's sheets. python pack.py <folder with npz> <public/assets/fx>"""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

ORDER = ['blast', 'blast2', 'billow', 'billow2', 'wisp', 'wisp2', 'flame', 'flame2', 'burst', 'burst2', 'splash', 'jet', 'star']
SIDE, TILE, FLOW, REACH = 16, 256, 64, 0.25
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
planes = [np.zeros((SIDE * TILE, SIDE * TILE), 'u1') for _ in range(8)]; flow = np.full((SIDE * FLOW, SIDE * FLOW * 2), 128, 'u1'); tiles, at = {}, 0

g = np.abs((np.arange(TILE) + 0.5) / TILE * 2 - 1); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
for name in ORDER:
    z = np.load(src / f'{name}.npz'); p, m = z['p'].astype('f4'), z['m'].astype('f4'); n = len(p); tiles[name] = {'at': at, 'n': n}
    standing = name[:5] in ('flame', 'burst', 'splas', 'jet'); y = (np.arange(TILE) + 0.5) / TILE
    rim = (1 - st(0.88, 1.0, g))[None, :] * ((st(0.0, 0.06, y) if standing else 1 - st(0.88, 1.0, g))[:, None])
    for i in range(n):
        q = p[i]; a = q[..., 7] * rim
        if name[:5] in ('burst', 'splas'):
            up = np.clip((1 - y) / 0.42, 0, 1)[:, None]; foot = 1 - st(0.55, 1.0, np.hypot(g[None, :] * 1.02, 1 - up)); a = a * (1 + (foot - 1) * st(0.12, 0.5, i / n))
        heat = q[..., 6]; hot = np.quantile(heat[a > 0.1], 0.997) if (a > 0.1).any() else 1
        q = np.concatenate([q[..., [0, 2, 4, 1, 3, 5]], np.clip(heat / max(hot, 0.02), 0, 1)[..., None], a[..., None]], -1)
        solid = np.clip(a * 12, 0, 1)[..., None]; low = q[..., :7] * solid; w = solid
        for s in (4, 16, 64):
            box = lambda v: v.reshape(TILE // s, s, TILE // s, s, -1).mean((1, 3)).repeat(s, 0).repeat(s, 1)
            bw = box(w); fill = np.where(bw > 1e-3, box(low) / np.maximum(bw, 1e-3), 0); q[..., :7] = np.where(solid > 0.99, q[..., :7], q[..., :7] * solid + fill * (1 - solid)) if s == 4 else np.where((solid < 0.02) & (box4 < 1e-3), fill, q[..., :7])
            if s == 4: box4 = bw
        c, r = (at + i) % SIDE, (at + i) // SIDE
        for k in range(8): planes[k][r * TILE:(r + 1) * TILE, c * TILE:(c + 1) * TILE] = np.round(np.clip(q[..., k], 0, 1) * 255)
        s = TILE // FLOW; small = lambda v: v.reshape(FLOW, s, FLOW, s, -1).mean((1, 3)); wt = small(p[i, ..., 7:8]); f = small(m[i] * p[i, ..., 7:8]); level = [(f, wt)]
        while level[-1][1].shape[0] > 4: level.append(tuple(v.reshape(v.shape[0] // 2, 2, v.shape[0] // 2, 2, -1).mean((1, 3)) for v in level[-1]))
        f = level[-1][0] / np.maximum(level[-1][1], 1e-4)
        for a, b in level[-2::-1]: f = f.repeat(2, 0).repeat(2, 1); k = np.clip(b * 8, 0, 1); f = f * (1 - k) + a / np.maximum(b, 1e-4) * k
        near = small(np.maximum(p[i, ..., 7:8], p[min(i + 1, n - 1), ..., 7:8]))[..., 0]; pad = np.pad(near, 1); near = np.maximum.reduce([np.roll(pad, (a, b), (0, 1))[1:-1, 1:-1] for a in (-1, 0, 1) for b in (-1, 0, 1)]); f = f * np.clip(near * 12, 0, 1)[..., None]
        for k in range(2): flow[r * FLOW:(r + 1) * FLOW, (c + k * SIDE) * FLOW:(c + k * SIDE + 1) * FLOW] = np.round(np.clip(f[..., k] / REACH * 0.5 + 0.5, 0, 1) * 255)
    at += n
assert at <= SIDE * SIDE, at
NAMES = ['right', 'top', 'front', 'left', 'under', 'behind', 'heat', 'alpha']
def save(job): name, im, q = job; Image.fromarray(im).save(out / f'{name}.webp', quality=q, method=6); return name, (out / f'{name}.webp').stat().st_size
with ThreadPoolExecutor(4) as ex: sizes = dict(ex.map(save, [*zip(NAMES, planes, [62] * 6 + [66, 76]), ('flow', flow, 88)]))
print(json.dumps(tiles)); print('layers', at, {k: f'{v / 1024:.0f}k' for k, v in sizes.items()}, f'{sum(sizes.values()) / 1e6:.2f} MB')
