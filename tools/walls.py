"""Packs the wall posters and painted shop signs into the one sheet the game loads.

  python tools/walls.py

art/images/walls/<id>.png -> public/assets/houses/posters.webp, 4 x 3 tiles in the order of POSTERS in src/view/env/houses/posters.ts.
The alpha channel holds the torn edges, the flakes that have come off and how much of the wall shows through.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
ORDER = ['bakery', 'cider', 'cinema', 'desert_tea_house', 'garage', 'mine_workers_dance', 'port_company', 'radio', 'railway', 'ski_wax', 'soap', 'tyres']
TILE, COLS = 512, 4


def noise(rng, sigma):
    n = nd.gaussian_filter(rng.standard_normal((TILE, TILE)), sigma, mode='wrap')
    return n / n.std()


def tile(name, k):
    rng = np.random.default_rng(k + 11)
    img = np.asarray(Image.open(ROOT / f'art/images/walls/{name}.png').convert('RGB').resize((TILE, TILE), Image.LANCZOS)).astype(np.float32)
    y, x = np.mgrid[0:TILE, 0:TILE]
    edge = np.minimum(np.minimum(x, TILE - 1 - x), np.minimum(y, TILE - 1 - y)).astype(np.float32)
    corner = np.minimum.reduce([np.hypot(x - a, y - b) for a in (0, TILE) for b in (0, TILE)])
    rag = noise(rng, 14) * 3 + noise(rng, 3) * 1.6
    keep = np.minimum(edge - 5 + rag, (corner - 26 + noise(rng, 20) * 16) * 0.7)
    flakes = noise(rng, 5) * 0.75 + noise(rng, 22) * 0.75 + noise(rng, 1.4) * 0.25
    keep = np.minimum(keep, (1.95 - flakes - 0.6 * np.exp(-edge / 40)) * 9)
    alpha = np.clip(keep * 0.35 + 0.5, 0, 1)
    pale = np.clip(1 - keep / 5, 0, 1)[..., None]
    grey = img @ np.array([0.3, 0.59, 0.11], np.float32)
    img = grey[..., None] * 0.62 + img * 0.38
    sun = np.clip(0.42 + 0.1 * noise(rng, 60) + 0.05 * noise(rng, 9), 0.2, 0.7)[..., None]
    img = img * (1 - sun) + np.array([158, 149, 131]) * sun
    streak = nd.gaussian_filter1d(nd.gaussian_filter(rng.standard_normal((TILE, TILE)), (0, 3.5), mode='wrap'), 70, axis=0, mode='wrap')
    damp = np.clip(streak / streak.std() * 0.5 + 0.2 + noise(rng, 45) * 0.3, 0, 1.4)[..., None]
    img = img * (1 - 0.24 * damp * np.array([0.8, 0.95, 1.15])) * (0.95 + 0.05 * noise(rng, 2)[..., None])
    img = img * (1 - 0.3 * pale) + np.array([186, 178, 160]) * 0.3 * pale
    thin = np.clip(0.74 + 0.1 * noise(rng, 40) + 0.07 * noise(rng, 2.2) - 0.1 * damp[..., 0], 0.42, 0.9)
    return np.dstack([np.clip(img, 0, 255), alpha * thin * 255]).astype(np.uint8)


rows = -(-len(ORDER) // COLS)
sheet = np.zeros((rows * TILE, COLS * TILE, 4), np.uint8)
for i, name in enumerate(ORDER):
    r, c = divmod(i, COLS)
    sheet[r * TILE:(r + 1) * TILE, c * TILE:(c + 1) * TILE] = tile(name, i)
out = ROOT / 'public/assets/houses/posters.webp'
Image.fromarray(sheet, 'RGBA').save(out, 'WEBP', quality=86, method=6, exact=True)
print(out.relative_to(ROOT), out.stat().st_size // 1024, 'KB')
