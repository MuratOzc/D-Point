"""Raw sheets from Blender to game files: python art/houses/pack.py <raw folder> [look.jpg [sheet ...]].
Four raw sheets go into one layer (4.5 mm a pixel, as fine as the walls). Colour in RGB; alpha = 0.25 glass, 0.63 own colour, 1 colour of the house, or the cut-out of a railing. Second picture: normal XY and roughness. Places of the pieces go to kit.ts."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

GAME = Path(__file__).resolve().parents[2]
RAW, OUT = Path(sys.argv[1]), GAME / 'public' / 'assets' / 'houses'
BRIGHTER = dict(logs=1.7)
LAYERS = dict(kit_a=('w1', 'w2', 'w3', 'w4'), kit_b=('d1', 'd2', 'd3', 'sh'), kit_c=('w5', 's1', 'i1', 'b1'), kit_t=('t1',))


def fill(a, w):
    """Grows covered pixels into the empty ones, so that small mip levels do not turn dark at the edges."""
    if min(w.shape) <= 1:
        return a
    aw = a * w[..., None]
    h = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2])
    s, sw = h(aw), h(w)
    small = fill(s / np.maximum(sw, 1e-6)[..., None], np.minimum(sw, 1.0))
    big = small.repeat(2, 0).repeat(2, 1)
    return aw + big * (1 - w[..., None])


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def one(f):
    z, meta = np.load(f), json.loads(f.with_suffix('.json').read_text())
    a = z['alpha'].astype(np.float32)
    un = lambda k: z[k].astype(np.float32) / np.maximum(a, 0.02)[..., None]
    col, nrm, val = (fill(un(k), (a > 0.5).astype(np.float32)) for k in ('col', 'nrm', 'val'))
    for q in meta['items']:
        if q['name'] in BRIGHTER:
            (u0, v0, u1, v1), h, w = q['rect'], *a.shape
            col[round((1 - v1) * h):round((1 - v0) * h), round(u0 * w):round(u1 * w)] *= BRIGHTER[q['name']]
    n = nrm * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    mask = np.clip(a, 0, 1) if meta['cut'] else 0.25 + 0.75 * val[..., 0]
    light = np.clip(0.35 + 0.8 * np.maximum(0, n @ np.array([-0.45, 0.6, 0.66])), 0, 1.3)[..., None]
    look = srgb(col * light * 1.4) if not meta['cut'] else srgb(col * light * 1.4) * mask[..., None] + 0.55 * (1 - mask[..., None])
    return meta, srgb(col), mask, n, val[..., 1], Image.fromarray(u8(look))


u8 = lambda x: (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)


def half(x):
    return (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4


def layer(name, sheets, done):
    c, m = np.full((1024, 1024, 4), 0.5, np.float32), np.full((1024, 1024, 3), 0.5, np.float32)
    kit = {}
    for i, s in enumerate(sheets):
        if s not in done:
            continue
        meta, col, mask, n, rough, _ = done[s]
        k = 1 if len(sheets) == 1 else 2
        f = half if k == 2 else (lambda x: x)
        x, y, w = 512 * (i % 2), 512 * (i // 2), 1024 // k
        c[y:y + w, x:x + w] = np.dstack([f(col), f(mask)])
        m[y:y + w, x:x + w] = np.dstack([f(n[..., :2] * 0.5 + 0.5), f(rough)])
        for q in meta['items']:
            u0, v0, u1, v1 = q['rect']
            ox, oy = x / 1024, 1 - (y + w) / 1024
            kit[q['name']] = [name, q['w'], q['h'], *(round(v, 5) for v in (ox + u0 / k, oy + v0 / k, ox + u1 / k, oy + v1 / k))]
    Image.fromarray(u8(c), 'RGBA').save(OUT / f'{name}.webp', quality=86, alpha_quality=90, method=6, exact=True)
    Image.fromarray(u8(m), 'RGB').resize((512, 512), Image.LANCZOS).save(OUT / f'{name}_n.webp', quality=88, method=6)
    return kit


if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex:
        done = {r[0]['sheet']: r for r in ex.map(one, sorted(RAW.glob('*.npz')))}
    kit = {}
    for name, sheets in LAYERS.items():
        if any(s in done for s in sheets):
            kit |= layer(name, sheets, done)
    rows = ''.join(f"  {k}: ['{v[0]}', {', '.join(map(str, v[1:]))}],\n" for k, v in kit.items())
    (GAME / 'src/view/env/houses/kit.ts').write_text(f"""/** Made by art/houses/pack.py. Pieces of buildings drawn on sheets: layer, width and height in metres, place on the sheet (u0, v0, u1, v1). */
export const KIT = {{
{rows}}} as const;
export type Piece = keyof typeof KIT;
""", newline='\n')
    print(len(kit), 'pieces;', sum(f.stat().st_size for f in OUT.glob('kit_*.webp')) // 1024, 'KB pictures')
    if len(sys.argv) > 2:
        ims = [r[5] for s, r in done.items() if s in sys.argv[3:] or len(sys.argv) == 3]
        n = len(ims)
        s = Image.new('RGB', (900 * min(n, 2), 900 * ((n + 1) // 2)))
        for i, im in enumerate(ims):
            s.paste(im.resize((900, 900), Image.LANCZOS), (900 * (i % 2), 900 * (i // 2)))
        s.save(sys.argv[2], quality=90)
