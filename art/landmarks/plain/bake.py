"""python art/landmarks/plain/bake.py orna|ornb [folder]   The sheets of ornaments.py without Blender: the fine models seen from the front, colour, occlusion from the depth, slopes, roughness, glass."""
import sys, time
from pathlib import Path
from soft import ROOT, corners, lib, np
from PIL import Image
import ornaments

sheet, out = sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'public/assets/houses'
SIZE, PX, t0 = ornaments.SIZE, ornaments.SIZE / 1024, time.time()
z, nor, col = np.full((SIZE, SIZE), -9, 'f4'), np.zeros((SIZE, SIZE, 3), 'f4'), np.zeros((SIZE, SIZE, 3), 'f4')
rough, mask, pictures, count = np.ones((SIZE, SIZE), 'f4'), np.ones((SIZE, SIZE), 'f4'), {}, 0


def picture(layer):
    if layer not in pictures:
        c, n = (np.asarray(Image.open(ROOT / f'public/assets/houses/{layer}{e}.webp').convert('RGB').resize((512, 512), Image.LANCZOS), 'f4')[::-1] / 255 for e in ('', '_n'))
        pictures[layer] = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4), n
    return pictures[layer]


def draw(k, key, x, y, texels):
    global count
    s = texels / ornaments.UNIT
    mats = {b[2].name: b[2] for b in k.parts[key]['bits']}
    for _, _, by in corners({key: k.parts[key]}):
        for name, (P, N, U, _room, F) in by.items():
            m = mats[name]
            own = 1.0 if name.startswith(('trim@none#ffffff', 'stucco@none#ffffff')) else 0.25 if m.glass else 0.63
            size = k.shape['sizes'][k.shape['layers'].index(m.layer)]
            tint, count = np.array(lib.lin(m.tint)) * m.k, count + len(P)
            X, Y, Z = P[..., 0] * texels * PX + x * PX, P[..., 1] * texels * PX + y * PX, P[..., 2] * s
            area = (X[:, 1] - X[:, 0]) * (Y[:, 2] - Y[:, 0]) - (X[:, 2] - X[:, 0]) * (Y[:, 1] - Y[:, 0])
            box = np.stack([X.min(1), X.max(1), Y.min(1), Y.max(1)], 1)
            for i in np.nonzero((area > 1e-6) & (box[:, 1] > 0) & (box[:, 0] < SIZE) & (box[:, 3] > 0) & (box[:, 2] < SIZE))[0]:
                a, b, c, d = max(0, int(box[i, 0])), min(SIZE, int(box[i, 1]) + 1), max(0, int(box[i, 2])), min(SIZE, int(box[i, 3]) + 1)
                px, py = np.arange(a, b)[None] + 0.5 - X[i, 0], np.arange(c, d)[:, None] + 0.5 - Y[i, 0]
                w1 = (px * (Y[i, 2] - Y[i, 0]) - (X[i, 2] - X[i, 0]) * py) / area[i]
                w2 = ((X[i, 1] - X[i, 0]) * py - px * (Y[i, 1] - Y[i, 0])) / area[i]
                deep = Z[i, 0] + w1 * (Z[i, 1] - Z[i, 0]) + w2 * (Z[i, 2] - Z[i, 0])
                r, q = np.nonzero((w1 >= -1e-6) & (w2 >= -1e-6) & (w1 + w2 <= 1 + 1e-6) & (deep > z[c:d, a:b]))
                if not len(r):
                    continue
                at, w = (r + c, q + a), np.stack([1 - w1[r, q] - w2[r, q], w1[r, q], w2[r, q]], 1)
                z[at], n = deep[r, q], w @ N[i]
                mask[at] = own
                if m.glass:
                    nor[at], col[at], rough[at] = n, (0.02, 0.025, 0.03), 0.08
                    continue
                uv = ((w @ U[i]) / size * 512).astype(int) % 512
                picked, slope = (t[uv[:, 1], uv[:, 0]] for t in picture(m.layer))
                e, g = P[i, 1:] - P[i, 0], U[i, 1:] - U[i, 0]
                turn = g[0, 0] * g[1, 1] - g[1, 0] * g[0, 1]
                if abs(turn) > 1e-9:
                    u, v = (e[0] * g[1, 1] - e[1] * g[0, 1]) / turn, (e[1] * g[0, 0] - e[0] * g[1, 0]) / turn
                    n = n + (slope[:, :1] * 2 - 1) * u / max(np.linalg.norm(u), 1e-9) + (slope[:, 1:2] * 2 - 1) * v / max(np.linalg.norm(v), 1e-9)
                nor[at], col[at], rough[at] = n / np.linalg.norm(n, axis=1, keepdims=True), picked * tint, slope[:, 2]


def occlusion():
    """Share of the sky each texel sees over its neighbours, 0.3 units around."""
    unit, seen = ornaments.UNIT * PX, np.zeros_like(z)
    for i in range(12):
        t, high = i / 12 * 2 * np.pi + 0.13, np.zeros_like(z)
        for r in (2, 5, 11, 22, 45, 76):
            high = np.maximum(high, (np.roll(z, (-round(np.sin(t) * r), -round(np.cos(t) * r)), (0, 1)) - z) * unit / r)
        seen += 1 - high ** 2 / (1 + high ** 2)
    return seen / 12


ornaments.place = draw
ornaments.lay(sheet)
col *= (0.16 + 0.89 * occlusion())[..., None]
up = np.maximum(nor[..., 2], 0.3)
half = ornaments.shrink
n = np.concatenate([half(np.clip(np.stack([nor[..., 0] / up, nor[..., 1] / up], -1) / 1.2, -1, 1), 4) * 0.5 + 0.5, half(rough[..., None], 4)], -1)
c = np.clip(half(col, 2), 0, 1)
c = np.concatenate([np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055), half(mask[..., None], 2)], -1)
for a, file, q in ((c, f'{sheet}.webp', 86), (n, f'{sheet}_n.webp', 90)):
    Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / file, quality=q, alpha_quality=90, method=6, exact=True)
    print(file, (out / file).stat().st_size // 1024, 'KB')
print(count, 'triangles', round(time.time() - t0), 's')
