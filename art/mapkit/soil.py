"""Ground texture set for the terrain. Usage: python -I art/mapkit/soil.py NAME COLOUR NORMAL_GL HEIGHT [--size 1024] [--even 0.8] [--crop x y w]
Writes public/assets/terrain/NAME_{c,n,h}.webp. --even takes out large light and dark patches so repeats do not show."""
import argparse, os
import numpy as np
from PIL import Image

def blur(a, r):
    f = np.fft.rfft2(a, axes=(0, 1)); n = a.shape[0]
    y = np.fft.fftfreq(n)[:, None]; x = np.fft.rfftfreq(n)[None, :]
    g = np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y))
    return np.fft.irfft2(f * (g[..., None] if a.ndim == 3 else g), s=a.shape[:2], axes=(0, 1))

p = argparse.ArgumentParser()
p.add_argument('name'); p.add_argument('colour'); p.add_argument('normal'); p.add_argument('height')
p.add_argument('--size', type=int, default=1024); p.add_argument('--even', type=float, default=0.8)
o = p.parse_args()
out = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'terrain', o.name)
load = lambda f, m: np.asarray(Image.open(f).convert(m).resize((o.size, o.size), Image.LANCZOS), np.float32) / 255
c = load(o.colour, 'RGB') ** 2.2
low = blur(c, o.size / 9)
c = np.clip(c * (1 - o.even + o.even * c.mean((0, 1)) / np.maximum(low, 1e-3)), 0, 1) ** (1 / 2.2)
h = load(o.height, 'L'); h = h - blur(h, o.size / 9) * o.even
a, b = np.percentile(h, [1, 99]); h = np.clip((h - a) / (b - a), 0, 1)
save = lambda a, s, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}_{s}.webp', quality=q, method=6)
save(c, 'c', 84); save(load(o.normal, 'RGB'), 'n', 86); save(h, 'h', 80)
print(o.name, 'mean linear', (c ** 2.2).mean((0, 1)).round(3), [os.path.getsize(f'{out}_{s}.webp') // 1024 for s in 'cnh'], 'KB')
