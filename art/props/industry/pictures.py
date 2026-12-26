"""python pictures.py sheets <in> <out> <name>...   |   sheet <out.jpg> <png>...   |   pairs <out.jpg> <before> <after> ..."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

what, *a = sys.argv[1:]
if what == 'sheets':
    src, out, names = Path(a[0]), Path(a[1]), a[2:]
    for n in names:
        for s, q in (('', 78), ('_n', 82)):
            f = out / f'{n}{s}.webp'
            Image.fromarray(np.load(src / f'{n}{s}.npy'), 'RGBA').save(f, 'WEBP', quality=q, alpha_quality=70, exact=True, method=6)
            print(f.name, f.stat().st_size // 1024, 'KB')
else:
    ims = [Image.open(p).convert('RGB') for p in a[1:]]
    w, h = ims[0].size
    if what == 'pairs':
        w, h, cols = 900, round(900 * h / w), 2
    else:
        cols = 3 if len(ims) > 4 else 2
        w, h = (640, round(640 * h / w)) if len(ims) > 6 else (w, h)
    sheet = Image.new('RGB', (w * cols, h * -(-len(ims) // cols)))
    for i, im in enumerate(ims):
        sheet.paste(im.resize((w, h), Image.LANCZOS), (i % cols * w, i // cols * h))
    sheet.save(a[0], quality=88)
