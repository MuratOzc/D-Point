"""python art/air/bake.py <dir written by export.ts> <id>...: paints the sheets into public/assets/air and notes the charts in src/view/vehicles/air/sheets.ts."""
import os
import re
import sys
import time
import numpy as np
from PIL import Image
from scipy import ndimage
from paints import SCHEMES, SHEEN, SIGNED
from skin import SIDE, Skin, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, TS = os.path.join(HERE, '../../public/assets/air'), os.path.join(HERE, '../../src/view/vehicles/air/sheets.ts')
HEAD = '''/** Written by art/air/bake.py. `scale`: sheet widths per metre; `reach`: metres to a panel line at full alpha. `charts`: for each surface its side, top and bottom view as [u, v, axis]; axis 1 = |x|, 2 = x, 3 = y runs across, negative when the view lies on its side, 0 = no such view. */
export interface Sheet { scale: number; reach: number; surfaces: readonly string[]; charts: readonly number[]; }
export const SHEETS = {
'''
TAIL = '} as const satisfies Record<string, Sheet>;\n'


def bake(src, ident):
    t = time.time()
    s = Skin(src, ident, SIGNED[ident])
    SCHEMES[ident](s)
    print(ident, 'painted', round(time.time() - t), flush=True)
    ao = s.occlusion()
    print(ident, 'shaded', round(time.time() - t), flush=True)
    s.col *= (.42 + .58 * ao)[:, None]
    n, k = s.size, s.k
    out = np.full((n, n, 4), 255, np.uint8)
    out[..., :3] = 90
    out[s.use, :3] = np.clip(s.col * 255 + .5, 0, 255)
    out[..., 3] = np.clip(s.dist / s.REACH * 255 + .5, 0, 255)
    sheen = SHEEN.get(ident, .35)
    metres = s.dist * s.px
    height = -.0009 * np.exp(-metres / .02)
    wave = noise(s.P * np.array([5.5, 5.5, 4.2], np.float32)) + .5 * noise(s.P * np.array([12, 12, 9], np.float32) + 4)
    height += s.grid(wave * .0011 * sheen) * np.clip(metres / .05, 0, 1)
    dy, dx = np.gradient(height, s.px)
    rng = np.random.default_rng(5)
    tilt = rng.normal(0, .011 * sheen, (s.n, 2))[s.lab]
    nz, nq = np.zeros((n, n), np.float32), np.zeros((n, n), np.float32)
    for c in s.charts:
        b = c['box']
        a, q = (dy, dx) if c['swap'] else (dx, dy)
        nz[b], nq[b] = tilt[b][..., 0] - a[b], tilt[b][..., 1] - q[b]
    shine = np.where(s.metal > .5, s.rough * .46, .54 + s.rough * .46)
    d = np.stack([.5 + nz * 2, .5 + nq * 2, s.grid(shine, .8)], -1)
    d = np.clip(d, 0, 1).reshape(n // 2, 2, n // 2, 2, 3).mean((1, 3))
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(out).save(f'{OUT}/{ident}_skin.webp', quality=92, alpha_quality=96, method=4, exact=True)
    Image.fromarray((d * 255 + .5).astype(np.uint8)).save(f'{OUT}/{ident}_form.webp', quality=92, method=4, use_sharp_yuv=True)
    charts = np.zeros((len(s.names), 3, 3))
    for c in s.charts:
        axis = 3 if c['view'] == SIDE else 2 if c['both'] else 1
        a, q = c['z0'], c['q0']
        u, v = (c['x'] + s_pad - (q if c['swap'] else a) * k) / n, (c['y'] + s_pad - (a if c['swap'] else q) * k) / n
        charts[c['surf'], c['view']] = u, v, -axis if c['swap'] else axis
    note(ident, k / n, s.REACH * s.px, s.names, charts.reshape(-1))
    size = sum(os.path.getsize(f'{OUT}/{ident}_{x}.webp') for x in ('skin', 'form'))
    print(f'{ident}: {k:.0f} px/m, {s.n} panels, {size / 1e6:.2f} MB, {time.time() - t:.0f} s', flush=True)


s_pad = 5.5


def note(ident, scale, reach, names, charts):
    rows = {}
    if os.path.exists(TS):
        rows = dict(re.findall(r'^  (\w+): (\{.*\}),$', open(TS, encoding='utf8').read(), re.M))
    num = lambda v: f'{v:.5f}'.rstrip('0').rstrip('.') or '0'
    rows[ident] = f"{{ scale: {scale:.6f}, reach: {reach:.4f}, surfaces: [{', '.join(repr(n) for n in names)}], charts: [{', '.join(num(v) for v in charts)}] }}"
    open(TS, 'w', encoding='utf8', newline='\n').write(HEAD + ''.join(f'  {i}: {rows[i]},\n' for i in SCHEMES if i in rows) + TAIL)


if __name__ == '__main__':
    for i in sys.argv[2:]:
        bake(sys.argv[1], i)
