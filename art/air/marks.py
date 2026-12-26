"""python art/air/marks.py: insignia, codes and stencils of all aircraft in public/assets/air/marks.webp, places noted in src/view/vehicles/air/marks.ts."""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
WIDE, HIGH, SS = 2048, 1024, 4
FONT = 'C:/Windows/Fonts/'
BLUE, WHITE, RED, BLACK = '#1f2d4c', '#e6e5df', '#a8231f', '#17181a'
LOW, PALE = '#4a5156', '#7d868b'


def canvas(w, h):
    im = Image.new('RGBA', (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def star(d, cx, cy, r, color):
    d.polygon([(cx + math.sin(i * math.pi / 5) * r * (.382 if i % 2 else 1), cy - math.cos(i * math.pi / 5) * r * (.382 if i % 2 else 1)) for i in range(10)], fill=color)


def usaf(h, blue, white, red=None, outline=False):
    r = h * SS / 2
    im, d = canvas(int(h * 2.02), h)
    cx, cy, R = im.width / 2, r, r * .98
    s, b = R / 1.125, R / 1.125 * .0625 * 2
    bar = lambda k, c: d.rectangle([cx - 2 * s - k, cy - s * .25 - k, cx + 2 * s + k, cy + s * .25 + k], fill=c)
    if outline:
        w = int(s * .07)
        bar(b * .5, blue)
        d.ellipse([cx - s - b * .5, cy - s - b * .5, cx + s + b * .5, cy + s + b * .5], fill=blue)
        for q in (-1, 1):
            d.rectangle([cx + q * 1.5 * s - .5 * s + w, cy - s * .25 + w * .6, cx + q * 1.5 * s + .5 * s - w, cy + s * .25 - w * .6], fill=(0, 0, 0, 0))
        star(d, cx, cy, s * .98, (0, 0, 0, 0))
        return im
    bar(b, blue)
    d.ellipse([cx - s - b, cy - s - b, cx + s + b, cy + s + b], fill=blue)
    for q in (-1, 1):
        x0, x1 = sorted((cx + q * s * .98, cx + q * 2 * s))
        d.rectangle([x0, cy - s * .25, x1, cy + s * .25], fill=white)
        if red:
            d.rectangle([x0, cy - s * .083, x1, cy + s * .083], fill=red)
    d.ellipse([cx - s, cy - s, cx + s, cy + s], fill=blue)
    star(d, cx, cy, s, white)
    return im


def red_star(h, border):
    im, d = canvas(int(h * 1.05), h)
    cx, cy, r = im.width / 2, im.height * .53, im.height * .52
    if border:
        star(d, cx, cy, r, '#b3261f')
        star(d, cx, cy, r * .92, WHITE)
        star(d, cx, cy, r * .78, '#b3261f')
    else:
        star(d, cx, cy, r, '#b02a22')
    return im


def cross(h, white, black):
    im, d = canvas(h, h)
    n = im.width
    t, w = n * .25, n * .068
    if black:
        d.rectangle([w * .4, n / 2 - t / 2, n - w * .4, n / 2 + t / 2], fill=black)
        d.rectangle([n / 2 - t / 2, w * .4, n / 2 + t / 2, n - w * .4], fill=black)
    for sx in (0, 1):
        for sy in (0, 1):
            f = lambda x, y: (n - x if sx else x, n - y if sy else y)
            for a, b in ((f(0, n / 2 - t / 2 - w), f(n / 2 - t / 2, n / 2 - t / 2)), (f(n / 2 - t / 2 - w, 0), f(n / 2 - t / 2, n / 2 - t / 2))):
                d.rectangle([min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])], fill=white)
    return im


K = 1
GLYPH = {
    '0': [[(0, K), (0, 6 - K), (K, 6), (4 - K, 6), (4, 6 - K), (4, K), (4 - K, 0), (K, 0), (0, K)]],
    '1': [[(1, 5), (2, 6), (2, 0)], [(1, 0), (3, 0)]],
    '2': [[(0, 5), (1, 6), (3, 6), (4, 5), (4, 3.6), (0, 1), (0, 0), (4, 0)]],
    '3': [[(0, 5), (1, 6), (3, 6), (4, 5), (4, 4), (3, 3.1), (1.5, 3.1)], [(3, 3.1), (4, 2.2), (4, 1), (3, 0), (1, 0), (0, 1)]],
    '4': [[(3, 0), (3, 6), (0, 2), (4, 2)]],
    '5': [[(4, 6), (0, 6), (0, 3.4), (3, 3.4), (4, 2.4), (4, 1), (3, 0), (1, 0), (0, 1)]],
    '6': [[(4, 5), (3, 6), (1, 6), (0, 5), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.4), (3, 3.4), (0, 3.4)]],
    '7': [[(0, 6), (4, 6), (4, 5), (1.6, 0)]],
    '8': [[(1, 3.1), (0, 4), (0, 5), (1, 6), (3, 6), (4, 5), (4, 4), (3, 3.1), (1, 3.1), (0, 2.2), (0, 1), (1, 0), (3, 0), (4, 1), (4, 2.2), (3, 3.1)]],
    '9': [[(0, 1), (1, 0), (3, 0), (4, 1), (4, 5), (3, 6), (1, 6), (0, 5), (0, 3.6), (1, 2.6), (4, 2.6)]],
    'A': [[(0, 0), (0, 5), (1, 6), (3, 6), (4, 5), (4, 0)], [(0, 2.6), (4, 2.6)]],
    'D': [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 1), (3, 0), (0, 0)]],
    'F': [[(4, 6), (0, 6), (0, 0)], [(0, 3.1), (3, 3.1)]],
    'H': [[(0, 0), (0, 6)], [(4, 0), (4, 6)], [(0, 3), (4, 3)]],
    'L': [[(0, 6), (0, 0), (4, 0)]],
    'M': [[(0, 0), (0, 6), (2, 3), (4, 6), (4, 0)]],
    'P': [[(0, 0), (0, 6), (3, 6), (4, 5), (4, 3.7), (3, 2.7), (0, 2.7)]],
    'W': [[(0, 6), (0, 0), (2, 3), (4, 0), (4, 6)]],
    ' ': [], '-': [[(.8, 3), (3.2, 3)]],
}


def block(text, h, color, weight=.95, edge=None, gap=1.35):
    u = h / (6 + weight)
    im, d = canvas(int(u * (len(text) * (4 + weight + gap) - gap)) + 2, h)
    for pas in ([edge, color] if edge else [color]):
        w = weight * u * SS * (1 if pas == color and not edge else 1.0 if pas == edge else .68)
        for i, ch in enumerate(text):
            x0 = (i * (4 + weight + gap) + weight / 2) * u * SS
            for line in GLYPH[ch]:
                p = [(x0 + x * u * SS, im.height - (y + weight / 2) * u * SS) for x, y in line]
                loop = line[0] == line[-1]
                way = [math.atan2(b[1] - a[1], b[0] - a[0]) for a, b in zip(p, p[1:])]
                turn = lambda i: math.tan(min(abs((way[i % len(way)] - way[i - 1] + math.pi) % (2 * math.pi) - math.pi), 1.6) / 2)
                for j, (a, b) in enumerate(zip(p, p[1:])):
                    l = math.hypot(b[0] - a[0], b[1] - a[1])
                    ex, ey = (b[0] - a[0]) / l * w * .5, (b[1] - a[1]) / l * w * .5
                    k0 = turn(j) if j or loop else 1 if min(abs(ex), abs(ey)) < 1e-6 else .42
                    k1 = turn(j + 1) if j + 1 < len(way) or loop else 1 if min(abs(ex), abs(ey)) < 1e-6 else .42
                    a, b = (a[0] - ex * k0, a[1] - ey * k0), (b[0] + ex * k1, b[1] + ey * k1)
                    d.polygon([(a[0] - ey, a[1] + ex), (b[0] - ey, b[1] + ex), (b[0] + ey, b[1] - ex), (a[0] + ey, a[1] - ex)], fill=pas)
    return im


def lettering(lines, size, color, font='bahnschrift.ttf', spacing=1.22, stroke=0, stroke_fill=None, align='left', slant=0.0, variation=None):
    f = ImageFont.truetype(FONT + font, size * SS)
    if variation:
        f.set_variation_by_name(variation)
    lines = lines if isinstance(lines, list) else [lines]
    pad = stroke * SS + SS * 2
    boxes = [f.getbbox(t, stroke_width=stroke * SS) for t in lines]
    w = max(b[2] - b[0] for b in boxes)
    step = size * SS * spacing
    top = boxes[0][1]
    h = int(step * (len(lines) - 1) + boxes[-1][3] - top)
    im = Image.new('RGBA', (int(w + 2 * pad + slant * h), h + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, (t, b) in enumerate(zip(lines, boxes)):
        x = pad + (0 if align == 'left' else (w - b[2] + b[0]) / 2) - b[0]
        d.text((x, pad - top + step * i), t, font=f, fill=color, stroke_width=stroke * SS, stroke_fill=stroke_fill)
    if slant:
        im = im.transform(im.size, Image.AFFINE, (1, slant, -slant * h, 0, 1, 0), Image.BICUBIC)
    return im


def framed(im, color, pad=.22):
    p = int(im.height * pad)
    out = Image.new('RGBA', (im.width + 2 * p, im.height + 2 * p), color)
    out.alpha_composite(im, (p, p))
    return out


def square_h(h):
    glyph = block('H', int(h * .74), '#dedcd4', 1.15)
    out = Image.new('RGBA', (h * SS, h * SS), BLACK)
    out.alpha_composite(glyph, ((out.width - glyph.width) // 2, (out.height - glyph.height) // 2))
    return out


def warning(h, text):
    im, d = canvas(int(h * 1.16), h)
    n, m = im.width, im.height
    d.polygon([(0, 0), (n, 0), (n / 2, m)], fill='#b3261f')
    d.polygon([(n * .1, m * .06), (n * .9, m * .06), (n / 2, m * .86)], outline=WHITE, width=int(m * .025))
    f = ImageFont.truetype(FONT + 'arialbd.ttf', int(m * .115))
    for i, t in enumerate(text):
        d.text((n / 2, m * (.17 + .135 * i)), t, font=f, fill=WHITE, anchor='mm')
    return im


def rescue(w):
    im, d = canvas(w, int(w * .3))
    n, m = im.size
    d.polygon([(0, m * .2), (n * .78, m * .2), (n * .78, 0), (n, m / 2), (n * .78, m), (n * .78, m * .8), (0, m * .8)], fill='#d4a72a')
    d.text((n * .4, m / 2), 'RESCUE', font=ImageFont.truetype(FONT + 'arialbd.ttf', int(m * .46)), fill=BLACK, anchor='mm')
    return im


def shark(h):
    im, d = canvas(int(h * 2.05), h)
    n, m = im.size
    up = lambda t: (n * (.02 + .95 * t), m * (.60 - .56 * t ** 1.8 + .10 * math.sin(t * 3.1)))
    low = lambda t: (n * (.02 + .95 * t), m * (.62 + .34 * math.sin(min(1, t * 1.02) * 2.6) ** .8 - .30 * t ** 3))
    T = [i / 60 for i in range(61)]
    grow = [(x, y - m * .03) for x, y in map(up, T)] + [(x, y + m * .03) for x, y in map(low, reversed(T))]
    d.polygon(grow, fill='#141516')
    d.polygon([up(t) for t in T] + [low(t) for t in reversed(T)], fill='#7d1f1d')
    for i in range(11):
        a, b = .1 + i * .08, .1 + (i + 1) * .08
        d.polygon([up(a), up(b), (up((a + b) / 2 - .012)[0], up((a + b) / 2)[1] + m * (.17 + .05 * math.sin(i * .35)))], fill='#e4e2da')
        d.polygon([low(a), low(b), (low((a + b) / 2 - .012)[0], low((a + b) / 2)[1] - m * (.13 + .04 * math.sin(i * .35)))], fill='#e4e2da')
    return im


def shark_eye(h):
    im, d = canvas(int(h * 1.7), h)
    n, m = im.size
    d.polygon([(0, m * .75), (n * .2, m * .2), (n * .6, 0), (n, m * .3), (n * .8, m * .85), (n * .35, m)], fill='#141516')
    d.polygon([(n * .12, m * .7), (n * .28, m * .28), (n * .6, m * .12), (n * .88, m * .36), (n * .72, m * .76), (n * .36, m * .88)], fill='#e4e2da')
    d.ellipse([n * .46, m * .26, n * .72, m * .7], fill='#141516')
    return im


def kills(n, h, fill, edge):
    im, d = canvas(int(h * 1.25 * n), h)
    m = im.height
    for i in range(n):
        x = i * m * 1.25
        d.rectangle([x, 0, x + m, m], fill=edge)
        t = m * .16
        d.rectangle([x + m * .12, m / 2 - t, x + m * .88, m / 2 + t], fill=fill)
        d.rectangle([x + m / 2 - t, m * .12, x + m / 2 + t, m * .88], fill=fill)
    return im


def stripes(w, h):
    im, d = canvas(w, h)
    for i in range(-2, w // h * 2 + 3):
        a = i * im.height * .9
        d.polygon([(a, im.height), (a + im.height * .45, im.height), (a + im.height * 1.45, 0), (a + im.height, 0)], fill='#c8a02c')
    return im


MARKS = {
    'usaf44': usaf(200, BLUE, WHITE),
    'usafLow': usaf(120, LOW, None, outline=True),
    'usafDark': usaf(100, '#23272a', None, outline=True),
    'star': red_star(190, True),
    'starPlain': red_star(150, False),
    'cross': cross(170, WHITE, BLACK),
    'crossWhite': cross(120, '#dcdbd3', None),
    'hl': block('HL', 170, BLACK, 1.05), 'p': block('P', 170, BLACK, 1.05), 'serial51': block('414417', 74, BLACK),
    'squareH': square_h(210), 'serial29': block('46229', 86, BLACK), 'nose29': block('29', 120, BLACK, 1.1),
    'seven': block('7', 170, '#c9a227', 1.2, edge=BLACK), 'bar': framed(Image.new('RGBA', (300 * SS, 30 * SS), '#c9a227'), BLACK, .2),
    'n24': block('24', 150, '#dedace', .95), 'n27': block('27', 170, '#2a5a9a', 1.15, edge='#dfe3e2'), 'n09': block('09', 130, '#b3302a', 1.15, edge='#dfe0d8'),
    'hd': block('HD', 120, LOW), 'af91': block('91 402', 52, LOW), 'af80': block('80 172', 52, LOW), 'wm': block('WM', 60, '#24282b'),
    'missLark': lettering('Miss Lark', 74, '#b3261f', 'segoescb.ttf', stroke=2, stroke_fill='#e6d9a0', slant=.1),
    'nightFerry': lettering('Night Ferry', 82, '#c8a02c', 'segoescb.ttf', stroke=3, stroke_fill=BLACK, slant=.08),
    'zaRodinu': lettering('За Родину!', 78, '#dedace', 'segoescb.ttf', slant=.06),
    'spirit': lettering('SPIRIT OF THE PLAINS', 26, '#202427', 'bahnschrift.ttf'),
    'kills': kills(6, 30, WHITE, BLACK),
    'shark': shark(230), 'eye': shark_eye(70),
    'rescue': rescue(150), 'ejection': warning(84, ['DANGER', 'EJECTION', 'SEAT']), 'intake': framed(lettering(['DANGER', 'JET INTAKE'], 22, '#b3261f', 'arialbd.ttf', align='center'), (0, 0, 0, 0), .05),
    'noStep': lettering('NO STEP', 22, BLACK, 'arialbd.ttf'), 'noStepRed': lettering('NO STEP', 22, '#a8231f', 'arialbd.ttf'), 'noStepLow': lettering('NO STEP', 20, LOW, 'arialbd.ttf'),
    'dataUs': lettering(['U.S. ARMY  P-51D-15-NA', 'SERIAL NO. A.F. 44-14417', 'SERVICE THIS AIRPLANE WITH', 'GRADE 100/130 FUEL. IF NOT', 'AVAILABLE T.O. 06-5-1 WILL BE', 'CONSULTED FOR EMERGENCY ACTION'], 11, BLACK, 'arialbd.ttf'),
    'dataB29': lettering(['U.S. ARMY  B-29-45-MO', 'SERIAL NO. A.F. 44-86229', 'CREW WEIGHT 2200 LBS', 'SERVICE WITH GRADE 100/130 FUEL'], 11, BLACK, 'arialbd.ttf'),
    'dataMod': lettering(['F110-GE-129  JP-8', 'GROUND HERE', 'PULL TO OPEN  TURN 1/4', 'T.O. 1F-16C-2-10'], 10, LOW, 'arialbd.ttf'),
    'fuelUs': framed(lettering(['FUEL 100/130', 'CAP. 92 U.S. GAL'], 12, WHITE, 'arialbd.ttf', align='center'), '#a8231f', .2),
    'nichtBetreten': lettering('Nicht betreten', 20, '#a8231f'), 'handHoch': lettering(['Hier anheben'], 16, BLACK),
    'sprit': framed(lettering(['C3', '400 ltr'], 20, BLACK, align='center'), '#c9a227', .16), 'dataDe': lettering(['Bf 109 K-4  W.Nr. 332 415', 'Leergewicht 2346 kg', 'Fluggewicht 3362 kg', 'Achtung! Beim Öffnen', 'Haube festhalten'], 11, BLACK),
    'dataRu': lettering(['ЗАПРАВКА Б-78', 'БАК 1  269 Л', 'НЕ СТАНОВИТЬСЯ', 'ОТКРЫТО - ЗАКРЫТО'], 11, WHITE), 'neStan': lettering('НЕ СТАНОВИТЬСЯ', 18, '#a8231f'), 'katapult': warning(76, ['ОПАСНО', 'КАТАПУЛЬТА']),
    'zazem': lettering(['ЗАЗЕМЛЕНИЕ', 'ЩИТОК №3', 'ПРОВЕРЬ ЗАМКИ'], 10, '#a8231f'), 'air150': framed(lettering(['ВОЗДУХ', '150 АТ'], 11, WHITE, align='center'), '#23262a', .2),
    'stripes': stripes(220, 26),
    'army': lettering('UNITED STATES ARMY', 54, BLACK, 'bahnschrift.ttf'), 'army99': block('05104', 40, BLACK),
}


def main():
    small = {}
    for name, im in MARKS.items():
        w, h = max(1, round(im.width / SS)), max(1, round(im.height / SS))
        a = np.asarray(im, np.float32) / 255
        a = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
        a = np.dstack([np.asarray(Image.fromarray(a[..., k]).resize((w, h), Image.BOX)) for k in range(4)])
        small[name] = np.dstack([a[..., :3] / np.maximum(a[..., 3:], 1e-4), a[..., 3]])
    order, x, y, row, pad, at = sorted(small, key=lambda n: -small[n].shape[0]), 6, 6, 0, 6, {}
    sheet = np.zeros((HIGH, WIDE, 4), np.float32)
    for n in order:
        h, w = small[n].shape[:2]
        if x + w + pad > WIDE:
            x, y, row = pad, y + row + pad * 2, 0
        assert y + h + pad <= HIGH, 'marks sheet full'
        sheet[y:y + h, x:x + w] = small[n]
        at[n] = (x, y, w, h)
        x, row = x + w + pad * 2, max(row, h)
    iy, ix = ndimage.distance_transform_edt(sheet[..., 3] < .5, return_distances=False, return_indices=True)
    sheet[..., :3] = sheet[..., :3][iy, ix]
    img = Image.fromarray((np.clip(sheet, 0, 1) * 255 + .5).astype(np.uint8))
    out = os.path.join(HERE, '../../public/assets/air')
    os.makedirs(out, exist_ok=True)
    img.save(f'{out}/marks.webp', quality=90, alpha_quality=100, method=4, exact=True)
    f = lambda v, n: f'{v / n:.6f}'.rstrip('0').rstrip('.')
    body = ''.join(f'  {n}: [{f(x, WIDE)}, {f(y + h, HIGH)}, {f(w, WIDE)}, {f(h, HIGH)}],\n' for n, (x, y, w, h) in at.items())
    ts = os.path.join(HERE, '../../src/view/vehicles/air/marks.ts')
    open(ts, 'w', encoding='utf8', newline='\n').write('/** Written by art/air/marks.py: left, bottom, width and height of each picture in marks.webp (twice as wide as high), 0 to 1, rows counted from the top. */\nexport const MARKS = {\n' + body + '} as const satisfies Record<string, readonly [number, number, number, number]>;\nexport type MarkName = keyof typeof MARKS;\n')
    print(len(at), 'marks, used height', y + row, os.path.getsize(f'{out}/marks.webp') // 1024, 'kB')


if __name__ == '__main__':
    main()
