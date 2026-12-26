"""Recolours three of the scans, then packs all seven ground sets with art/mapkit/soil.py. Usage: python -I art/snow/soils.py FOLDER (ambientCG 1K-JPG sets, one folder each)."""
import os, subprocess, sys
import numpy as np
from PIL import Image

root, tool = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'mapkit', 'soil.py')
f = lambda a, s: os.path.join(root, a, f'{a}_1K-JPG_{s}.jpg')
c = np.asarray(Image.open(f('Snow015', 'Color')).convert('RGB'), np.float32) / 255
green = np.clip((c[..., 1] - np.maximum(c[..., 0], c[..., 2])) * 5, 0, 1)[..., None]
needle = c.mean(-1, keepdims=True) * np.array([0.86, 0.72, 0.55])
Image.fromarray((np.clip(c * (1 - green * 0.85) + needle * green * 0.85, 0, 1) * 255).astype(np.uint8)).save(os.path.join(root, 'wood.png'))
i = np.asarray(Image.open(f('Ice003', 'Color')).convert('RGB'), np.float32) / 255
grey = i.mean(-1, keepdims=True)
Image.fromarray((np.clip(grey + (np.array([0.86, 1.02, 1.12]) - 1) * grey + (i - grey) * 0.35, 0, 1) * 255).astype(np.uint8)).save(os.path.join(root, 'ice.png'))
k = np.asarray(Image.open(f('Rock051', 'Color')).convert('RGB'), np.float32) / 255
grey = k.mean(-1, keepdims=True)
Image.fromarray((np.clip(grey * np.array([0.98, 1.0, 1.03]) + (k - grey) * 0.22, 0, 1) * 255).astype(np.uint8)).save(os.path.join(root, 'rock.png'))
for name, src, colour, even in [('snow_soft', 'Snow010A', None, 0.8), ('snow_wind', 'Snow008A', None, 0.7), ('snow_dirt', 'Snow012', None, 0.8), ('snow_steps', 'Snow011', None, 0.8), ('snow_wood', 'Snow015', 'wood.png', 0.7), ('snow_ice', 'Ice003', 'ice.png', 0.5), ('snow_rock', 'Rock051', 'rock.png', 0.6)]:
    subprocess.run([sys.executable, '-I', tool, name, os.path.join(root, colour) if colour else f(src, 'Color'), f(src, 'NormalGL'), f(src, 'Displacement'), '--even', str(even)], check=True)
