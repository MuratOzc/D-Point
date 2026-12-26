"""python art/props/street/labels.py <folder of the scans>: lettering and prints for signs, crates, posters and papers, as <folder>/labels/*.png."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

OUT = Path(sys.argv[1]) / 'labels'
WALLS = Path(__file__).resolve().parents[2] / 'images' / 'walls'
F = 'C:/Windows/Fonts/'
OUT.mkdir(parents=True, exist_ok=True)


def font(name, size, weight=None):
    f = ImageFont.truetype(F + name, size)
    if weight:
        f.set_variation_by_name(weight)
    return f


def fit(d, text, name, w, h, weight=None):
    s = int(h)
    while s > 6:
        f = font(name, s, weight)
        b = d.textbbox((0, 0), text, font=f)
        if b[2] - b[0] <= w and b[3] - b[1] <= h:
            return f, b
        s -= 2
    return f, b


def write(d, text, box, name='bahnschrift.ttf', fill=(24, 24, 24), weight='SemiBold', align='mid'):
    x0, y0, x1, y1 = box
    f, b = fit(d, text, name, x1 - x0, y1 - y0, weight if name.startswith('bahn') else None)
    w, h = b[2] - b[0], b[3] - b[1]
    x = x0 if align == 'left' else x1 - w if align == 'right' else (x0 + x1 - w) / 2
    d.text((x - b[0], (y0 + y1 - h) / 2 - b[1]), text, font=f, fill=fill)


def board(name, w, h, ground, draw):
    im = Image.new('RGB', (w, h), ground)
    draw(ImageDraw.Draw(im), im)
    im.save(OUT / f'{name}.png')


CREAM, BLACK, YELLOW = (226, 219, 198), (26, 25, 24), (222, 176, 52)


def finger(place, km):
    def draw(d, im):
        d.rectangle((6, 8, 1010, 192), outline=BLACK, width=7)
        write(d, place, (115, 46, 700, 154), align='left')
        write(d, km, (760, 52, 985, 148), align='right')
    return draw


for i, (place, km) in enumerate((('Station', '1,2'), ('Centre', '0,8'), ('Nord', '14'), ('Depot', '3,5'))):
    board(f'finger{i}', 1100, 200, CREAM, finger(place, km))


def plate(text):
    def draw(d, im):
        d.rounded_rectangle((12, 12, 1187, 447), 26, outline=BLACK, width=10)
        write(d, text, (70, 130, 1130, 330))
    return draw


for i, text in enumerate(('Saint-Orme', 'Qasr Hadid', 'Hvitdal', 'Varnburg', 'Porto Sereno')):
    board(f'place{i}', 1200, 460, YELLOW if i in (0, 3) else CREAM, plate(text))


def customs(d, im):
    d.rectangle((12, 12, 1187, 447), outline=(150, 28, 22), width=26)
    write(d, 'HALT', (90, 60, 1110, 250), weight='Bold')
    write(d, 'ZOLL  ·  DOUANE', (90, 290, 1110, 390), weight='SemiBold')


def mines(d, im):
    write(d, 'MINEN', (40, 250, 660, 400), weight='Bold')
    c = (350, 130)
    d.ellipse((c[0] - 68, c[1] - 88, c[0] + 68, c[1] + 34), fill=BLACK)
    d.rounded_rectangle((c[0] - 38, c[1] + 6, c[0] + 38, c[1] + 72), 8, fill=BLACK)
    for s in (-1, 1):
        d.ellipse((c[0] + s * 30 - 19, c[1] - 34, c[0] + s * 30 + 19, c[1] + 6), fill=CREAM)
        d.line((c[0] + s * 13, c[1] + 40, c[0] + s * 13, c[1] + 70), fill=CREAM, width=5)
    d.polygon([(c[0], c[1] + 2), (c[0] - 9, c[1] + 24), (c[0] + 9, c[1] + 24)], fill=CREAM)
    for a, b in (((90, 70), (235, 200)), ((90, 200), (235, 70)), ((465, 70), (610, 200)), ((465, 200), (610, 70))):
        d.line((*a, *b), fill=BLACK, width=20)


board('customs', 1200, 460, CREAM, customs)
board('mines', 700, 420, CREAM, mines)

for p in sorted(WALLS.glob('*.png')):
    im = Image.open(p).convert('RGB')
    im.thumbnail((700, 1000))
    im.save(OUT / f'wall_{p.stem}.png')


def paper(head, seed):
    import random
    g = random.Random(seed)

    def draw(d, im):
        write(d, head, (30, 26, 570, 104), 'georgiab.ttf')
        d.line((30, 116, 570, 116), fill=BLACK, width=3)
        write(d, g.choice(('FRONT HOLDS AT THE RIVER', 'HARBOUR UNDER FIRE', 'SNOW CLOSES THE PASS')), (30, 126, 570, 176), 'georgiab.ttf')
        d.rectangle((210, 192, 570, 420), fill=(120, 116, 108))
        for k in range(9):
            x, y = g.randint(215, 520), g.randint(200, 390)
            d.rectangle((x, y, x + g.randint(10, 50), y + g.randint(8, 28)), fill=(g.randint(50, 190),) * 3)
        for c in range(3):
            y = 192 if c == 0 else 432
            while y < 780:
                w = g.randint(140, 168)
                d.line((30 + c * 184, y, 30 + c * 184 + w, y), fill=(74, 70, 64), width=4)
                y += 9
    return draw


for i, head in enumerate(('The Courier', 'Tagblatt', 'La Gazette')):
    board(f'paper{i}', 600, 800, (168, 153, 120), paper(head, i))


def stencil(lines, ground=(255, 255, 255), ink=BLACK):
    def draw(d, im):
        n = len(lines)
        for i, t in enumerate(lines):
            write(d, t, (20, 12 + i * 190 // n, 580, 6 + (i + 1) * 190 // n), weight='Bold', fill=ink)
    return draw


for i, lines in enumerate((('8,8 cm', '3 PATR.'), ('7,62 x 1200', 'LOS 14/43'), ('FRAGILE',), ('LOT 218', 'NETTO 40 kg'))):
    board(f'stencil{i}', 600, 200, (255, 255, 255), stencil(lines))

def epitaph(name, years, words):
    def draw(d, im):
        ink = (62, 58, 52)
        d.rectangle((22, 22, 578, 578), outline=ink, width=5)
        d.line((300, 60, 300, 170), fill=ink, width=12)
        d.line((262, 95, 338, 95), fill=ink, width=12)
        write(d, name, (60, 205, 540, 300), 'georgiab.ttf', ink)
        write(d, years, (110, 325, 490, 395), 'georgia.ttf', ink)
        write(d, words, (80, 440, 520, 520), 'georgiai.ttf', ink)
    return draw


for i, words in enumerate((('A. MOREL', '1861 - 1918', 'en paix'), ('KARL LINDT', '1899 - 1940', 'unvergessen'), ('M. & J. OSEN', '1874 - 1931', 'hvil i fred'))):
    board(f'epitaph{i}', 600, 600, (176, 170, 156), epitaph(*words))


def mile(d, im):
    write(d, '14', (50, 40, 350, 250), weight='Bold')
    write(d, 'km', (120, 270, 280, 350))


def menu(d, im):
    chalk = (214, 210, 198)
    write(d, 'Café', (60, 30, 440, 150), 'georgiai.ttf', chalk)
    d.line((60, 170, 440, 170), fill=chalk, width=4)
    for i, (what, price) in enumerate((('Kaffee', '30'), ('Kakao', '45'), ('Kuchen', '60'), ('Suppe', '80'), ('Bier', '55'))):
        y = 200 + i * 88
        write(d, what, (60, y, 300, y + 52), 'georgiai.ttf', chalk, align='left')
        write(d, price, (350, y, 440, y + 48), 'georgia.ttf', chalk, align='right')


def kiosk(d, im):
    write(d, 'ZEITUNGEN  ·  JOURNAUX', (40, 30, 960, 130), 'georgiab.ttf', CREAM)


board('mile', 400, 400, (214, 208, 190), mile)
board('menu', 500, 700, (30, 34, 32), menu)
board('kiosk', 1000, 160, (34, 58, 46), kiosk)

KILIM = ((0x8a2a20, 0x20344c, 0xd8b070), (0x27425e, 0xa8442c, 0xe0cfa0), (0xa8622a, 0x5a1f22, 0xe6d3a2), (0x74202a, 0xb98a3c, 0x1f2c34), (0x46563c, 0xc27a34, 0xe8d8b0))


def kilim(seed, colors):
    """Woven rug, 2 to 2.2, drawn on a grid of 8 pixel knots so that every slant runs in steps."""
    a, b, c = [(x >> 16, x >> 8 & 255, x & 255) for x in colors]
    W, H, q = 100, 110, 8

    def draw(d, im):
        def knot(x, y, col):
            d.rectangle((x * q, y * q, x * q + q - 1, y * q + q - 1), fill=col)
        for y in range(H):
            for x in range(W):
                e = min(x, W - 1 - x, y, H - 1 - y)
                m = (abs((x % 34) - 17) + abs(((y + (seed % 2) * 18) % 37) - 18))
                if e < 3:
                    col = b
                elif e < 5:
                    col = c
                elif e < 13:
                    along = x if min(y, H - 1 - y) == e else y
                    t = abs(along % 10 - 5)
                    col = c if t + abs(e - 9) < 4 else b if t + abs(e - 9) < 6 else a
                elif e < 15:
                    col = c
                else:
                    col = (c if m < 3 else b if m < 7 else a if m < 9 else c if m < 11 else b if m < 13 and seed != 2 else a)
                    if seed in (2, 4) and (x + y) % 12 < 2 and m > 14:
                        col = b
                knot(x, y, tuple(int(k * (0.90 + 0.1 * ((x * 7 + y * 13) % 5) / 4)) for k in col))
    return draw


for i, colors in enumerate(KILIM):
    board(f'rug{i}', 800, 880, (0, 0, 0), kilim(i, colors))


def noise(rng, shape, sigma):
    n = nd.gaussian_filter(rng.standard_normal(shape), sigma, mode='wrap')
    return n / n.std()


def faded(img, rng, sun=0.42, grey=0.62):
    """Bleached, yellowed and run down by rain like the wall posters of tools/walls.py."""
    shape = img.shape[:2]
    img = (img @ np.array([0.3, 0.59, 0.11]))[..., None] * grey + img * (1 - grey)
    s = np.clip(sun + 0.1 * noise(rng, shape, 60) + 0.05 * noise(rng, shape, 9), sun - 0.22, sun + 0.28)[..., None]
    img = img * (1 - s) + np.array([158, 147, 122]) * s
    streak = nd.gaussian_filter1d(nd.gaussian_filter(rng.standard_normal(shape), (0, 3.5), mode='wrap'), 70, axis=0, mode='wrap')
    damp = np.clip(streak / streak.std() * 0.5 + 0.2 + noise(rng, shape, 45) * 0.3, 0, 1.4)[..., None]
    return img * (1 - 0.24 * damp * np.array([0.8, 0.95, 1.15])) * (0.95 + 0.05 * noise(rng, shape, 2)[..., None])


def bills():
    """What is left on half the round of an advertising pillar, 1.95 x 2.5 m; the left edge meets the right one."""
    rng, W, H = np.random.default_rng(11), 1000, 1280
    scan = Image.open(OUT.parent / 'concrete_c.jpg').convert('RGB').resize((W, W), Image.LANCZOS)
    im = np.vstack([np.asarray(scan), np.asarray(scan)])[:H].astype(np.float64)
    im = im / im.mean((0, 1)) * np.array([104, 100, 92]) * (1 + 0.05 * noise(rng, (H, W), 40)[..., None])

    def paste(pic, x, y, w, turn, corners=(), strips=(), rag=1.0, thin=0.96, holes=2.05):
        nonlocal im
        h = pic.size[1] * w // pic.size[0]
        img = faded(np.asarray(pic.resize((w, h), Image.LANCZOS)).astype(np.float64), rng, sun=0.36, grey=0.55) * np.array([1.16, 1.12, 1.0])
        v, u = np.mgrid[0:h, 0:w].astype(np.float64)
        n = lambda q: noise(rng, (h, w), q)
        rough = n(13) * 5 + n(3) * 2.2
        keep = np.minimum.reduce([u, w - 1 - u, v, h - 1 - v]) - 5 + rag * rough
        for cx, cy, r in corners:
            keep = np.minimum(keep, (abs(u - cx * w) * 0.8 + abs(v - cy * h) - r * w + n(16) * 9 + rough) * 0.7)
        for at, top, wide in strips:
            low = np.clip((v / h - top) / (1 - top), 0, 1)
            keep = np.minimum(keep, np.where(v > top * h, abs(u - (at + 0.05 * np.sin(v / 37)) * w) - wide * w * low ** 0.6 + rough, 99))
        keep = np.minimum(keep, (holes - n(5) * 0.75 - n(22) * 0.75 - n(1.4) * 0.25) * 9)
        pale = np.clip(1 - abs(keep - 2) / 4, 0, 1)[..., None]
        img = img * (1 - 0.45 * pale) + np.array([176, 166, 142]) * 0.45 * pale
        a = np.clip(keep * 0.35 + 0.5, 0, 1)
        shade = nd.gaussian_filter(a, 4) * 0.3
        a = a * np.clip(thin + 0.08 * n(40) + 0.06 * n(2.2), 0.5, 1)
        flat = np.dstack([img, a * 255, shade * 255]).clip(0, 255).astype(np.uint8)
        flat = np.dstack([np.asarray(Image.fromarray(flat[..., k]).rotate(turn, Image.BICUBIC, expand=True)) for k in range(5)]).astype(np.float64)
        rows, cols = np.arange(flat.shape[0]) + y, (np.arange(flat.shape[1]) + x) % W
        ok = (rows >= 0) & (rows < H)
        at, flat = np.ix_(rows[ok], cols), flat[ok]
        a, shade = flat[..., 3:4] / 255, flat[..., 4:5] / 255
        im[at] = im[at] * (1 - shade * (1 - a)) * (1 - a) + flat[..., :3] * a

    def bill(ground, ink, lines, h=420):
        p = Image.new('RGB', (300, h), ground)
        d = ImageDraw.Draw(p)
        d.rectangle((10, 10, 289, h - 11), outline=ink, width=4)
        y = 26
        for t, k in lines:
            write(d, t, (26, y, 274, y + k), 'georgiab.ttf', ink)
            y += k + 16
        return p

    wall = lambda n: Image.open(OUT / f'wall_{n}.png').convert('RGB')
    r = lambda a, b: int(rng.integers(a, b))
    old = [wall(n) for n in ('bakery', 'garage', 'cider', 'port_company', 'soap')]
    for i in range(30):
        w, h = r(130, 330), r(120, 330)
        if i % 3:
            pic = Image.new('RGB', (w, h), ((186, 172, 140), (170, 152, 118), (146, 112, 92), (128, 130, 124), (176, 158, 112))[r(0, 5)])
        else:
            src = old[r(0, 5)].resize((420, 420), Image.LANCZOS)
            x, y = r(0, 420 - w), r(0, 420 - h)
            pic = src.crop((x, y, x + w, y + h))
        paste(pic, r(0, W), r(-20, H - 90), w, float(rng.uniform(-4, 4)), corners=[(r(0, 2), r(0, 2), float(rng.uniform(0.2, 0.6)))], rag=2.4, thin=0.8, holes=1.5)
    paste(bill((206, 192, 156), (120, 30, 24), (('STADT-', 60), ('THEATER', 60), ('DER FALKE', 46), ('Oper in 3 Akten', 34), ('Samstag 19 Uhr', 34), ('KASSE 17 UHR', 28))), 40, 40, 290, 1.2, [(1, 1, 0.5)], [(0.2, 0.55, 0.09)])
    paste(wall('cinema'), 350, 60, 350, -0.8, [(0, 0, 0.22), (1, 1, 0.34)], [(0.36, 0.5, 0.05)])
    paste(wall('soap'), 712, 34, 300, 1.4, [(1, 1, 0.6)])
    paste(bill((176, 160, 74), (26, 25, 24), (('ZIRKUS', 74), ('KORDA', 80), ('Löwen', 44), ('Pferde', 44), ('Hochseil', 44))), 690, 372, 270, -1.6, [(0, 1, 0.55), (1, 0, 0.2)], [(0.72, 0.3, 0.12)])
    paste(wall('radio'), 30, 462, 340, -1.2, [(1, 0, 0.36)], [(0.12, 0.35, 0.08)])
    paste(wall('railway'), 390, 440, 310, 1.0, [(0, 1, 0.62)], [(0.8, 0.6, 0.07)])
    paste(wall('tyres'), 706, 764, 320, 0.8, [(1, 0, 0.42), (0, 1, 0.25)], [(0.55, 0.45, 0.1)])
    paste(wall('mine_workers_dance'), 60, 836, 330, 1.6, [(1, 0, 0.45), (0, 1, 0.3)])
    paste(bill((196, 190, 168), (30, 44, 74), (('KONZERT', 54), ('im Stadtpark', 38), ('Sonntag 15 Uhr', 36), ('EINTRITT FREI', 40)), 300), 408, 800, 280, -1.0, [(1, 0, 0.3)], [(0.3, 0.4, 0.1)])
    paste(bill((172, 118, 98), (32, 26, 24), (('BEKANNT-', 50), ('MACHUNG', 50), ('Ausgang ab', 34), ('21 Uhr verboten', 34)), 270), 420, 1010, 250, 2.0, [(0, 0, 0.3), (1, 1, 0.42)], rag=1.6)
    runs = nd.gaussian_filter1d(nd.gaussian_filter(rng.standard_normal((H * 2, W)), (0, 5), mode='wrap'), 160, axis=0, mode='wrap')[:H]
    runs = np.clip(runs / runs.std() - 0.35, 0, 2.2) * np.linspace(1, 0.45, H)[:, None]
    foot = np.clip(np.linspace(-5.5, 1, H), 0, 1)[:, None] * (0.8 + 0.25 * noise(rng, (H, W), 18))
    dirt = np.clip(0.2 * runs + 0.4 * foot + 0.06 * np.clip(noise(rng, (H, W), 30), 0, 2), 0, 0.7)[..., None]
    im = im * (1 - dirt) + np.array([58, 49, 36]) * dirt
    Image.fromarray(im.clip(0, 255).astype(np.uint8)).save(OUT / 'bills.png')


bills()
print(len(list(OUT.glob('*.png'))), 'labels')
