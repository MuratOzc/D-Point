"""Cuts the action bar pictures to size: art/images/bar/<id>.png -> public/assets/hud/<id>.webp

  python tools/bar.py            all of them
  python tools/bar.py ap heat    only these

Squares become 256 px, the guns of the thin strip 384 x 96. What is transparent around the object is cut away; the
picture itself stays as it was drawn.
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art/images/bar', ROOT / 'public/assets/hud'
MARGIN = 0.03


def cut(src: Path) -> int:
    im = Image.open(src).convert('RGBA')
    box = im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
    if box is None:
        raise SystemExit(f'{src.name} is empty')
    im = im.crop(box)
    w, h = (384, 96) if src.stem.startswith('gun_') else (256, 256)
    k = min(w * (1 - 2 * MARGIN) / im.width, h * (1 - 2 * MARGIN) / im.height)
    im = im.convert('RGBa').resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).convert('RGBA')
    frame = Image.new('RGBA', (w, h))
    frame.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    out = OUT / f'{src.stem}.webp'
    frame.save(out, quality=92, method=6, alpha_quality=100)
    return out.stat().st_size


OUT.mkdir(parents=True, exist_ok=True)
only = sys.argv[1:]
for f in sorted(SRC.glob('*.png')):
    if f.stem != 'overview' and (not only or f.stem in only):
        print(f.stem, cut(f))
