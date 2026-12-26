"""Turns painted crew art, badges and key art into what the game loads.

  python tools/crew.py            every picture in art/images/crew, art/images/badges and art/images/key
  python tools/crew.py mika ...   only these

art/images/crew/<id>_decal.png     full figure, transparent  -> public/assets/crew/<id>.webp (hips up, square, outline closed; a picture wider than tall is a finished half-figure and stays whole)
art/images/crew/<id>_portrait.png  head and shoulders        -> public/assets/crew/<id>_portrait.webp (made from the sticker when it is missing)
art/images/badges/<id>.png         transparent badge         -> public/assets/crew/<id>.webp
art/images/key/<id>.png            wide painting             -> public/assets/key/<id>.webp
Then add the character or badge as one line in src/content/looks.ts.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
CREW, BADGES, KEY, OUT = ROOT / 'art/images/crew', ROOT / 'art/images/badges', ROOT / 'art/images/key', ROOT / 'public/assets/crew'
SIDE, BADGE, FACE, CREAM, INK = 1024, 768, 640, np.array([246, 238, 226]), np.array([28, 24, 22])
CUT = {'captain_rei': 0.545}
FACE_FROM_STICKER = {'juno_9'}
SCRAPS = {'nadia': [(0, 440, 70, 600), (660, 395, 735, 480), (825, 835, 935, 925)]}


def hips_up(img: Image.Image, cut: float) -> Image.Image:
    a = np.asarray(img.convert('RGBA')).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    solid = a[..., 3] > 128
    row = np.where(solid[int(h * cut)])[0]
    mid, half = (row[0] + row[-1]) / 2, max(1, (row[-1] - row[0]) / 2)
    line = h * cut + 16 * (1 - ((xx - mid) / half) ** 2)
    band = nd.distance_transform_edt(solid)
    edge = float(np.median(band[int(h * 0.1):int(h * cut)].max(axis=1))) and 24
    keep = solid & (yy < line + edge)
    under = keep & (yy >= line)
    ink = keep & (yy >= line - 5) & (yy < line) & (band > edge - 4)
    a[under, :3] = CREAM
    a[ink, :3] = INK
    soft = nd.gaussian_filter(keep.astype(np.float32), 1.1)
    round_ = nd.binary_opening(keep, structure=np.hypot(*np.mgrid[-14:15, -14:15]) <= 14)
    a[..., 3] = np.where(yy > line - 30, nd.gaussian_filter(round_.astype(np.float32), 1.1) * 255, np.minimum(a[..., 3], soft * 255 * 1.6))
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def square(img: Image.Image, side: int = SIDE) -> Image.Image:
    img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
    room = side - 24
    k = room / max(img.size)
    size = (round(img.width * k), round(img.height * k))
    a = np.asarray(img).astype(np.float32)
    clear = a[..., 3] < 8
    a[clear, :3] = CREAM
    pre = Image.fromarray(a.astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
    out = Image.new('RGBA', (side, side), (*CREAM.tolist(), 0))
    out.paste(pre, ((side - size[0]) // 2, (side - size[1]) // 2))
    return out


def card(img: Image.Image) -> Image.Image:
    img = img.crop(img.getchannel('A').getbbox())
    img = img.resize((FACE - 28, round(img.height * (FACE - 28) / img.width)), Image.LANCZOS)
    fall = np.linspace(0, 1, FACE)[:, None, None]
    back = np.broadcast_to(np.array([122, 130, 92]) * (1 - fall) + np.array([58, 66, 46]) * fall, (FACE, FACE, 3))
    out = Image.fromarray(back.astype(np.uint8), 'RGB').convert('RGBA')
    out.alpha_composite(img, (14, FACE - 14 - img.height))
    return out.convert('RGB')


def save(img: Image.Image, name: str, quality: int, out: Path = OUT) -> None:
    out.mkdir(parents=True, exist_ok=True)
    f = out / f'{name}.webp'
    img.save(f, 'WEBP', quality=quality, method=6, exact=True)
    print(f'{f.relative_to(ROOT)} {f.stat().st_size // 1024} KB')


def without_scraps(img: Image.Image, boxes: list[tuple[int, int, int, int]]) -> Image.Image:
    a = np.asarray(img).astype(np.float32)
    for x0, y0, x1, y1 in boxes:
        part = a[y0:y1, x0:x1]
        dark = np.median(part[part.max(axis=2) < 70], axis=0)
        scrap = nd.binary_dilation(part.min(axis=2) > 150, iterations=3)
        k = nd.gaussian_filter(scrap.astype(np.float32), 0.8)[..., None]
        a[y0:y1, x0:x1] = part * (1 - k) + dark * k
    return Image.fromarray(a.astype(np.uint8), 'RGB')


def sticker(f: Path, who: str) -> None:
    img = Image.open(f).convert('RGBA')
    save(square(img if img.width > img.height else hips_up(img, CUT.get(who, 0.525))), who, 86)
    if who in FACE_FROM_STICKER or not (CREW / f'{who}_portrait.png').exists():
        save(card(img), f'{who}_portrait', 84)


def portrait(f: Path, who: str) -> None:
    if who not in FACE_FROM_STICKER and (CREW / f'{who}_decal.png').exists():
        save(without_scraps(Image.open(f).convert('RGB'), SCRAPS.get(who, [])).resize((FACE, FACE), Image.LANCZOS), f'{who}_portrait', 84)


def badge(f: Path, who: str) -> None:
    save(square(Image.open(f).convert('RGBA'), BADGE), who, 88)


def key(f: Path, who: str) -> None:
    save(Image.open(f).convert('RGB').resize((1920, 1080), Image.LANCZOS), who, 78, OUT.parent / 'key')


only = set(sys.argv[1:])
with ThreadPoolExecutor(4) as pool:
    jobs = [pool.submit(make, f, f.stem.removesuffix(end)) for make, folder, end in ((sticker, CREW, '_decal'), (portrait, CREW, '_portrait'), (badge, BADGES, ''), (key, KEY, ''))
            for f in sorted(folder.glob(f'*{end}.png')) if not only or f.stem.removesuffix(end) in only]
    for job in jobs:
        job.result()
