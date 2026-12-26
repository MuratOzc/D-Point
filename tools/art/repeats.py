"""How strongly a repeated picture shows its repeats, and a way to even it out.

python tools/art/repeats.py                            measures all pictures and writes tools/art/repeats.json
python tools/art/repeats.py even <strength> <file> ... evens out broad light and dark (0 = nothing, 1 = all), then measures

broad: spread of the brightness of large areas, mark: the strongest single spot, both in percent of the mean.
"""
import glob, hashlib, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

HOME = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS, LIST = os.path.join(HOME, 'public', 'assets'), os.path.join(HOME, 'tools', 'art', 'repeats.json')
SHEETS = re.compile(r'houses/(kit_\w|orn\w|posters|wallpaper)\.|buildings/fittings\.')

def pictures():
    found = [os.path.relpath(f, ASSETS).replace(os.sep, '/') for d in ('terrain', 'houses', 'buildings') for f in glob.glob(f'{ASSETS}/{d}/*.*')]
    return sorted(f for f in found if f.endswith(('.jpg', '.webp')) and not re.search(r'_[nh]\.', f) and not SHEETS.match(f))

linear = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
display = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 0, 1) ** (1 / 2.4) - 0.055)
read = lambda f, mode='RGB': np.asarray(Image.open(f).convert(mode), np.float64) / 255

def blurred(a, size):
    """Blur that goes on over the border; size is a share of the picture."""
    k = [np.exp(-2 * (np.pi * size * np.fft.fftfreq(n) * n) ** 2) for n in a.shape]
    return np.fft.ifft2(np.fft.fft2(a) * k[0][:, None] * k[1][None]).real

def measure(name):
    path = f'{ASSETS}/{name}'
    parts = [open(path, 'rb').read()]
    light = linear(read(path)) @ (0.2126, 0.7152, 0.0722)
    height = re.sub(r'_c\.', '_h.', path)
    if height != path and os.path.exists(height):
        parts.append(open(height, 'rb').read())
        h = Image.open(height).convert('L').resize(light.shape[::-1], Image.BILINEAR)
        t = np.clip((np.asarray(h, np.float64) / 255 - 0.05) / 0.7, 0, 1)
        light = light * (0.72 + 0.56 * t * t * (3 - 2 * t))
    light = light / light.mean() - 1
    return name, {'sha': hashlib.sha1(b''.join(parts)).hexdigest()[:12], 'broad': round(100 * float(blurred(light, 1 / 12).std()), 1), 'mark': round(100 * float(np.abs(blurred(light, 1 / 24)).max()), 1)}

def even(path, strength):
    im = Image.open(path)
    alpha = im.getchannel('A') if im.mode == 'RGBA' else None
    color = linear(read(path))
    for c in range(3):
        a = color[..., c]
        for size in (1 / 9, 1 / 22):
            a = a * np.clip(a.mean() / np.maximum(blurred(a, size), 1e-4), 0.4, 2.5) ** strength
        color[..., c] = a * color[..., c].mean() / a.mean()
    out = Image.fromarray(np.uint8(np.round(display(color) * 255)))
    if alpha: out.putalpha(alpha)
    save(out, path)
    height = re.sub(r'_c\.', '_h.', path)
    if height != path and os.path.exists(height):
        h = read(height, 'L')
        h = np.clip(h - strength * (blurred(h, 1 / 14) - h.mean()), 0, 1)
        save(Image.fromarray(np.uint8(np.round(h * 255))).convert(Image.open(height).mode), height)

def save(im, path):
    im.save(path, **({'quality': 90, 'method': 6} if path.endswith('.webp') else {'quality': 90, 'optimize': True}))

if __name__ == '__main__':
    if sys.argv[1:2] == ['even']:
        for f in sys.argv[3:]:
            even(f, float(sys.argv[2]))
    with ProcessPoolExecutor(6) as p:
        rows = dict(p.map(measure, pictures()))
    open(LIST, 'w', newline='\n').write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in rows.items()) + '\n}\n')
    print('\n'.join(f"{v['broad']:6} {v['mark']:6}  {k}" for k, v in sorted(rows.items(), key=lambda r: -r[1]['mark'])))
