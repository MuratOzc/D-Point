"""python art/cockpit/sheets.py <preview dir> [layer or team ...]: the shared surfaces of all cockpits and the lettering of each team, each in a process of its own.

Six square layers and one of print for each team (german, allies, usjets, rujets), a colour and a form picture each, in public/assets/air/cabin/.
Colour: RGB, roughness in alpha. paint, metal, leather, cloth, bakelite, trim are neutral: half brightness means "the tint of the part"; print keeps its own colours.
Form: normal X and Y (+Y up; of paint four times as steep as it is, or the compression would show), B where paint chips first, A how deep a point lies.
labels.json (trim) and labels_<team>.json (print) tell the Blender kit where each piece is and how large it is in metres. Lettering stands in letters_<team>.py.
"""
import importlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
OUT, TEX, N = ROOT / 'public/assets/air/cabin', ROOT / 'art/_work/street/tex', 1024
SHOW = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def noise(seed, lo, hi, beta=1.0, stretch=(1, 1)):
    """Even noise without a seam, 0..1; `lo` and `hi` are the longest and shortest waves in pixels."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((N, N)))
    y, x = np.meshgrid(np.fft.fftfreq(N) * stretch[1], np.fft.fftfreq(N) * stretch[0], indexing='ij')
    k = np.hypot(x, y)
    band = (k > 1 / lo) & (k < 1 / hi)
    g = np.fft.ifft2(f * band / np.maximum(k, 1e-6) ** beta).real
    return ((g.argsort(axis=None).argsort() + .5) / g.size).reshape(g.shape)


def scratches(seed, n, length, width=1.0, along=None):
    r, k = np.random.default_rng(seed), 2
    im = Image.new('L', (N * k, N * k))
    d = ImageDraw.Draw(im)
    for _ in range(n):
        x, y = r.random(2) * N * k
        a = r.random() * np.pi if along is None else along + r.normal(0, .12)
        bend, l = r.normal(0, .25), r.exponential(length) * k
        pts = [(x + np.cos(a + bend * t) * l * t, y + np.sin(a + bend * t) * l * t) for t in np.linspace(0, 1, 7)]
        c = int(90 + 165 * r.random())
        for ox in (-N * k, 0, N * k):
            for oy in (-N * k, 0, N * k):
                d.line([(px + ox, py + oy) for px, py in pts], fill=c, width=max(1, int(width * k * (.5 + r.random()))))
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255


def soft(a, s):
    return nd.gaussian_filter(a, s, mode='wrap')


def slope(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    return np.clip(-dx * k, -.95, .95), np.clip(dy * k, -.95, .95)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x < .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)


def linear(x):
    return np.where(x < .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)


def byte(x):
    return np.clip(np.rint(np.asarray(x) * 255), 0, 255).astype(np.uint8)


def save(name, rgb, rough, nx, ny, chip, deep, quality=66, size=512):
    if rgb.ndim == 2:
        rgb = np.repeat(rgb[..., None], 3, 2)
    c = np.dstack([byte(rgb), byte(rough)])
    f = np.dstack([byte(nx * .5 + .5), byte(ny * .5 + .5), byte(chip), byte(deep)])
    for a, end, q in ((c, '', quality), (f, '_n', quality - 4)):
        im = Image.fromarray(a, 'RGBA')
        if size < N:
            im = Image.merge('RGBA', [b.resize((size, size), Image.LANCZOS) for b in im.split()])
        im.save(OUT / f'{name}{end}.webp', quality=q, alpha_quality=45, method=6, exact=True)
    SHOW.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.hstack([c[..., :3], f[..., :3], np.repeat(c[..., 3:], 3, 2)])).resize((1536, 512)).save(SHOW / f'{name}.jpg', quality=88)
    print(name, sum((OUT / f'{name}{e}.webp').stat().st_size for e in ('', '_n')) // 1024, 'KB')


def neutral(m):
    """A multiplier around 1 as it is stored."""
    return srgb(np.clip(m, 0, 2) / 2)


def paint():
    peel, dirt, big = noise(1, 14, 4, .6), noise(2, 300, 12, 1.5), noise(3, 900, 160, 1.6)
    fine, long = scratches(4, 420, 26, .7), scratches(5, 46, 130, .8)
    rub = soft(noise(6, 500, 60, 1.4), 2)
    dust = np.clip((dirt - .62) / .38, 0, 1) ** 1.6
    m = 1 + (big - .5) * .16 + (dirt - .5) * .10 + (noise(7, 5, 2, .2) - .5) * .05
    m = m + fine * .20 * (rub > .35) + long * .32 + dust * .10
    rough = .50 + (dirt - .5) * .22 + dust * .16 - np.clip(rub - .7, 0, 1) * .5 + fine * .08
    h = peel * .16 + soft(noise(8, 60, 18, 1), 1) * .45 - fine * .7 - long * 1.2
    nx, ny = slope(h, 3.6)
    blob = noise(9, 60, 6, 1.1)
    chip = np.clip(.72 * blob + .28 * noise(10, 14, 3, .8) + .35 * long + .15 * fine, 0, 1)
    save('paint', neutral(m), rough, nx, ny, chip, np.ones((N, N)) - fine * .1, 54, N)


def metal():
    brush = noise(21, 420, 2, .55, (.05, 1))
    fine, long = scratches(22, 520, 40, .6), scratches(23, 60, 160, .8)
    tarn = noise(24, 420, 14, 1.5)
    m = 1 + (brush - .5) * .20 - np.clip(tarn - .55, 0, 1) * .85 + fine * .22 + long * .25
    rough = .36 + (brush - .5) * .20 + np.clip(tarn - .5, 0, 1) * .62 - fine * .06
    nx, ny = slope(soft(brush, .6) * 1.6 - fine * 1.2 - long * 1.6, .55)
    save('metal', neutral(m), rough, nx, ny, tarn, np.ones((N, N)))


def scan(name, size=N):
    get = lambda k: np.asarray(Image.open(TEX / f'{name}_{k}.jpg').convert('RGB' if k != 'r' else 'L').resize((size, size), Image.LANCZOS), float) / 255
    return linear(get('c')), get('n') * 2 - 1, get('r')


def from_scan(name, src, contrast, rough_at, bump, seed, polish, wear=.25):
    c, n, r = scan(src)
    l = c @ [.21, .72, .07]
    m = 1 + (l / soft(l, 120) - 1) * contrast
    rub = noise(seed, 400, 30, 1.5)
    m = m * (1 + (rub - .5) * wear)
    rough = np.clip(rough_at + (r - r.mean()) * .8 - (rub - .5) * polish, .2, 1)
    save(name, neutral(m), rough, np.clip(n[..., 0] * bump, -1, 1), np.clip(n[..., 1] * bump, -1, 1), rub, np.clip(1 + (l / soft(l, 14) - 1) * .8, 0, 1))


def bakelite():
    swirl, dust = noise(41, 260, 8, 1.7), noise(42, 200, 6, 1.1)
    fine, grain = scratches(43, 380, 18, .6), noise(44, 7, 2, .3)
    d = soft(np.clip((dust - .6) / .4, 0, 1), 5)
    m = 1 + (swirl - .5) * .22 + fine * .5 + d * .18
    rough = .40 + d * .10 + fine * .2 + (grain - .5) * .1
    nx, ny = slope(grain * .7 - fine * .9 + swirl, .7)
    save('bakelite', neutral(m), rough, nx, ny, swirl, np.ones((N, N)))


LABELS = {}


def trim():
    """Strips that repeat along U. (name, height in pixels, metres one repeat is long, metres the strip is high)."""
    m, rough, h, deep = np.ones((N, N)), np.full((N, N), .7), np.zeros((N, N)), np.ones((N, N))
    x = np.arange(N) / N
    at = 0

    def strip(name, px, long, high):
        nonlocal at
        LABELS[name] = dict(strip=True, v0=1 - (at + px) / N, v1=1 - at / N, long=long, high=high)
        rows = slice(at, at + px)
        at += px + 8
        X, Y = np.meshgrid(x * long, (np.arange(px) + .5) / px * high)
        return rows, X, Y

    def put(rows, a, b, c, d):
        m[rows], rough[rows], h[rows], deep[rows] = a, b, c, d

    nz = noise(51, 200, 4, 1.2)
    rows, X, Y = strip('webbing', 256, .16, .045)
    p = .16 / 80
    zig = np.abs(((Y / .045 * 6) % 1) - .5) * 2
    w = np.sin((X / p + zig * 1.6) * 2 * np.pi)
    thread = np.sin(Y / .045 * 72 * np.pi) * .35
    edge = np.clip(np.minimum(Y, .045 - Y) / .0022, 0, 1)
    seam = np.exp(-((np.minimum(Y, .045 - Y) - .0055) / .0006) ** 2) * (np.sin(X / .16 * 2 * np.pi * 32) > -.35)
    z = nz[rows]
    put(rows, 1 + w * .13 + thread * .10 - (1 - edge) * .25 + (z - .5) * .45 - seam * .12, .86 + w * .04, (w * .9 + thread * .8) * edge + np.sqrt(np.clip(edge, 0, 1)) * 4 + seam * 2.2, .82 + .18 * np.clip(w + .6, 0, 1))
    rows, X, Y = strip('stitch', 96, .128, .016)
    s = (X / .128 * 32) % 1
    cord = np.clip(1 - ((s - .5) / .36) ** 2, 0, 1) * np.clip(1 - ((Y - .008 - (s - .5) * .0011) / .0011) ** 2, 0, 1)
    ditch = np.exp(-((Y - .008) / .0024) ** 2)
    put(rows, 1 - ditch * .30 + cord * 1.0 + (nz[rows] - .5) * .2, .72 - cord * .1, cord ** .5 * 4 - ditch * 5, 1 - ditch * .35)
    rows, X, Y = strip('conduit', 96, .064, .03)
    r = np.abs(np.sin(X / .064 * np.pi * 16))
    put(rows, .55 + .6 * r ** .6 + (nz[rows] - .5) * .2, .42 + .2 * (1 - r), r ** .7 * 9, .35 + .65 * r)
    rows, X, Y = strip('braid', 96, .06, .03)
    a, b = np.sin((X / .06 * 16 + Y / .03 * 6) * 2 * np.pi), np.sin((X / .06 * 16 - Y / .03 * 6) * 2 * np.pi)
    q = np.maximum(a, b)
    put(rows, .85 + .22 * q + (nz[rows] - .5) * .3, np.full_like(X, .82), q * 2.6, .7 + .3 * np.clip(q, 0, 1))
    rows, X, Y = strip('seal', 64, .2, .012)
    t = Y / .012
    bead = np.sqrt(np.clip(1 - ((t - .38) / .34) ** 2, 0, 1))
    put(rows, .9 + (nz[rows] - .5) * .5 + bead * .1, .78 - bead * .1, bead * 10, .5 + .5 * bead)
    rows, X, Y = strip('hinge', 96, .12, .014)
    k = (X / .12 * 8) % 1
    gap = np.clip(np.minimum(k, 1 - k) / .04, 0, 1)
    roll = np.sqrt(np.clip(1 - ((Y / .014 - .5) / .46) ** 2, 0, 1))
    put(rows, .75 + .3 * roll * gap + (nz[rows] - .5) * .3, .5 + (1 - gap) * .3, roll * 14 * (.75 + .25 * gap), .3 + .7 * gap * roll ** .4)
    rows, X, Y = strip('ribs', 128, .064, .03)
    r = np.clip(np.sin(X / .064 * 2 * np.pi * 8) * 1.6, -1, 1)
    put(rows, 1 + r * .14 + (nz[rows] - .5) * .3, .6 - r * .12, r * 4, .75 + .25 * r)
    rows, X, Y = strip('knurl', 96, .032, .008)
    a, b = np.sin((X / .032 * 24 + Y / .008 * 6) * 2 * np.pi), np.sin((X / .032 * 24 - Y / .008 * 6) * 2 * np.pi)
    put(rows, 1 + a * b * .2, .45 - a * b * .1, a * b * 2.4, .8 + .2 * a * b)
    nx, ny = slope(h, .32)
    save('trim', neutral(m), rough, nx, ny, nz, deep, 76, N)


FONT = 'C:/Windows/Fonts/bahnschrift.ttf'
PX = 3400


def font(px, kind='SemiBold SemiCondensed'):
    f = ImageFont.truetype(FONT, int(px))
    f.set_variation_by_name(kind)
    return f


WHITE, BLACK, RED, YELLOW = (226, 224, 212), (22, 23, 24), (150, 26, 20), (206, 160, 34)
COMMON = (('screw', 16), ('nut', 16), ('fuse', 22), ('lampred', 16), ('lampgreen', 16), ('lampyellow', 16), ('eye', 40), ('uvlamp', 16), ('lens', 40))


class Plate:
    """What a plate drawn by a function gets: places are shares of the plate from its upper left corner, sizes shares of its height."""
    def __init__(self, d, box, ink):
        self.d, self.box, self.ink, self.w, self.h = d, box, ink, box[2] - box[0], box[3] - box[1]

    def at(self, x, y):
        return self.box[0] + x * self.w, self.box[1] + y * self.h

    def text(self, x, y, s, size, ink=None, width=None, bold=False, anchor='mm'):
        """`width` is the share of the plate the word may fill."""
        px, kind = size * self.h, 'Bold' if bold else 'SemiBold SemiCondensed'
        f = font(px, kind)
        while width and f.getlength(s) > width * self.w and px > 7:
            px *= .94
            f = font(px, kind)
        self.d.text(self.at(x, y), s, font=f, fill=ink or self.ink, anchor=anchor)

    def line(self, x0, y0, x1, y1, ink=None, px=2):
        self.d.line((*self.at(x0, y0), *self.at(x1, y1)), fill=ink or self.ink, width=px)

    def rect(self, x0, y0, x1, y1, ink=None, line=None, px=2):
        self.d.rectangle((*self.at(x0, y0), *self.at(x1, y1)), fill=ink, outline=line, width=px)


def dial_face(size, k=4, lo=-2.3, hi=2.3, n=25, every=5, words=(), unit=None, hand=None, red=None, unit_at=1.55):
    """A small instrument that stands still. Angles in radians from the top, clockwise."""
    big = Image.new('RGB', (size * k, size * k), (20, 21, 22))
    q, R = ImageDraw.Draw(big), size * k / 2
    pt = lambda ang, r: (R + np.sin(ang) * R * r, R - np.cos(ang) * R * r)
    for i in range(n):
        t, long = lo + (hi - lo) * i / (n - 1), i % every == 0
        q.line([pt(t, .92), pt(t, .74 if long else .83)], fill=WHITE, width=int(R * (.045 if long else .022)))
    for i, w in enumerate(words):
        q.text(pt(lo + (hi - lo) * i / (len(words) - 1), .55), w, font=font(R * .24), fill=WHITE, anchor='mm')
    if unit:
        q.text((R, R * unit_at), unit, font=font(R * .2), fill=WHITE, anchor='mm')
    if red:
        q.arc((R * .1, R * .1, R * 1.9, R * 1.9), np.degrees(red[0]) - 90, np.degrees(red[1]) - 90, fill=RED, width=int(R * .07))
    if hand is not None:
        q.line([pt(hand + np.pi, .2), pt(hand, .72)], fill=(236, 234, 220), width=int(R * .055))
        q.ellipse((R * .88, R * .88, R * 1.12, R * 1.12), fill=(50, 51, 52))
    return big.resize((size, size), Image.LANCZOS)


def flow_eye(size, k=4):
    big = Image.new('RGB', (size * k, size * k), (20, 21, 22))
    q, R = ImageDraw.Draw(big), size * k / 2
    for i in range(-3, 4):
        q.rounded_rectangle((R * .42, R + i * R * .19 - R * .055, R * 1.58, R + i * R * .19 + R * .055), R * .05, fill=(196, 180, 96) if i % 2 else (64, 66, 66))
    return big.resize((size, size), Image.LANCZOS)


def print_sheet(team):
    """All lettering of one team from letters_<team>.py. What is on the sheet already keeps its place, so finished cockpits stay right when words are added."""
    words = importlib.import_module(f'letters_{team}')
    im, met, z = Image.new('RGB', (N, N), (86, 94, 99)), np.zeros((N, N)), np.zeros((N, N))
    rough, d = np.full((N, N), .55), ImageDraw.Draw(im)
    known = Path(__file__).parent / f'labels_{team}.json'
    was, taken = json.loads(known.read_text()) if known.exists() else {}, np.zeros((N, N), bool)
    things = [(name, w, w, PX) for name, w in COMMON] + [(name, o['size'], o['size'], PX) for name, o in words.DIALS.items()] + [(p[0], p[1], p[2], p[6] if len(p) > 6 else PX) for p in words.PLATES]
    if len({t[0] for t in things}) < len(things):
        raise SystemExit(f'a name is used twice in letters_{team}.py')
    size = lambda w, h, s: (int(round(w * s / 1000)), int(round(h * s / 1000)))
    spots = {}

    def settle(name, x, y, w, h, s):
        pw, ph = size(w, h, s)
        taken[y:y + ph + 4, x:x + pw + 4] = True
        spots[name] = (x, y, x + pw, y + ph)
        LABELS[name] = dict(u0=(x + .5) / N, u1=(x + pw - .5) / N, v0=1 - (y + ph - .5) / N, v1=1 - (y + .5) / N, w=w / 1000, h=h / 1000)

    for name, w, h, s in things:
        o = was.get(name)
        if o and abs(o['w'] - w / 1000) < 1e-9 and abs(o['h'] - h / 1000) < 1e-9:
            x, y = round(o['u0'] * N - .5), round((1 - o['v1']) * N - .5)
            if (round(o['u1'] * N + .5) - x, round((1 - o['v0']) * N + .5) - y) == size(w, h, s):
                settle(name, x, y, w, h, s)
    for name, w, h, s in sorted((t for t in things if t[0] not in spots), key=lambda t: -t[2] * t[3]):
        pw, ph = size(w, h, s)
        full = np.pad(taken.cumsum(0, dtype=np.int32).cumsum(1), ((1, 0), (1, 0)))
        a, b = min(ph + 4, N), min(pw + 4, N)
        free = np.argwhere(full[a:, b:] - full[:-a, b:] - full[a:, :-b] + full[:-a, :-b] == 0)
        if not len(free):
            raise SystemExit(f'print sheet {team} is full at {name}: give large plates fewer pixels (7th value, now {PX} for one metre)')
        settle(name, int(free[0][1]), int(free[0][0]), w, h, s)

    def text(cx, cy, s, px, col, kind='SemiBold SemiCondensed', width=None):
        f = font(px, kind)
        while width and f.getlength(s) > width and px > 7:
            px *= .94
            f = font(px, kind)
        d.text((cx, cy), s, font=f, fill=col, anchor='mm')

    def height(box, fn):
        a, b, c, e = box
        Y, X = np.mgrid[b:e, a:c]
        u, v = (X - (a + c - 1) / 2) / ((c - a) / 2), (Y - (b + e - 1) / 2) / ((e - b) / 2)
        z[b:e, a:c] = fn(u, v)
        return u, v, np.s_[b:e, a:c]

    for name, w, h, back, ink, lines, *_ in words.PLATES:
        a, b, c, e = box = spots[name]
        d.rectangle((a, b, c - 1, e - 1), fill=back or (71, 78, 83))
        pw, ph = c - a, e - b
        if callable(lines):
            lines(Plate(d, box, ink))
        else:
            n = len(lines)
            for i, t in enumerate(lines):
                big = t.startswith('*')
                text((a + c) / 2, b + ph * (i + .5 + (.12 if n > 1 else 0)) / (n + (.24 if n > 1 else 0)), t.lstrip('*'), ph / n * (1.0 if big else .74), ink, 'Bold' if big else 'SemiBold SemiCondensed', pw * (.9 if n > 1 or w < 24 else .72))
        if back and w >= 30 and h < 20 and not callable(lines):
            for q in (a + ph * .42, c - ph * .42):
                d.ellipse((q - ph * .15, (b + e) / 2 - ph * .15, q + ph * .15, (b + e) / 2 + ph * .15), fill=(120, 116, 106))
        if back:
            u, v, at = height(box, lambda u, v: np.clip(np.minimum((1 - np.abs(u)) * pw / 2, (1 - np.abs(v)) * ph / 2) / 3, 0, 1) * 3)
            rough[at] = .42
    arr = np.asarray(im).astype(float) / 255
    deep = np.ones((N, N))
    for name in [n for n, _ in COMMON] + list(words.DIALS):
        a, b, c, e = box = spots[name]
        if name == 'eye' or name in words.DIALS:
            face = flow_eye(c - a) if name == 'eye' else dial_face(c - a, **{k: v for k, v in words.DIALS[name].items() if k != 'size'})
            arr[b:e, a:c] = np.asarray(face, float) / 255
            u, v, at = height(box, lambda u, v: np.where(np.hypot(u, v) < .95, 0, 2.))
            rough[at] = .34
            continue
        u, v, at = height(box, lambda u, v: u * 0)
        r, ang = np.hypot(u, v), np.arctan2(v, u)
        rnd = np.random.default_rng(len(name) * 7).standard_normal(r.shape)
        if name in ('screw', 'nut'):
            slot = np.clip((np.abs(u * .94 + v * .34) - .085) / .03, 0, 1) if name == 'screw' else np.ones_like(r)
            if name == 'nut':
                hexa = np.cos(((ang + np.pi / 6) % (np.pi / 3)) - np.pi / 6) * r
                body = np.clip((.80 - hexa) / .05, 0, 1)
                hole = np.clip((r - .42) / .05, 0, 1)
                z[at] = body * 9 - (1 - hole) * 3
                tone = np.array([.46, .40, .33]) * (.62 + .38 * body * hole)[..., None]
                deep[at] = .55 + .45 * body
            else:
                z[at] = np.sqrt(np.clip(1.25 - r * r, 0, 1.25)) * 7 - (1 - slot) * 7
                tone = np.array([.50, .43, .35]) * (.22 + .78 * slot)[..., None] * (1.06 - .4 * np.clip(r - .74, 0, 1) / .26)[..., None]
                deep[at] = .3 + .7 * slot
            arr[at] = srgb(linear(tone) * (1 + soft(rnd, 1.6)[..., None] * .5))
            rough[at], met[at] = .42, 1
        elif name == 'fuse':
            ring = np.exp(-((r - .52) / .085) ** 2) + (r < .15)
            arr[at] = np.where(ring[..., None] > .5, np.array(WHITE) / 255, .075)
            z[at] = np.clip((.96 - r) / .1, 0, 1) * 4 - np.exp(-((r - .8) / .05) ** 2) * 1.5
            rough[at] = .38
        else:
            col = dict(lampred=(.62, .05, .03), lampgreen=(.07, .36, .12), lampyellow=(.80, .47, .06), uvlamp=(.10, .08, .16), lens=(.05, .07, .075))[name]
            facet = .72 + .28 * np.cos(r * 14) if name != 'lens' else 1 - .5 * r
            arr[at] = np.clip(np.array(col) * (facet * 1.1)[..., None], 0, 1)
            z[at] = np.sqrt(np.clip(1.1 - r * r, 0, 2)) * (10 if name != 'lens' else 4)
            rough[at] = .12
    g, n2 = noise(61, 120, 4, 1.2), scratches(62, 160, 16, .6)
    arr = srgb(linear(arr) * (1 + (g - .5) * .3)[..., None] + (n2 * .035)[..., None])
    nx, ny = slope(z, .30)
    save(f'print_{team}', arr, np.clip(rough + (g - .5) * .14 + n2 * .1, .08, 1), nx, ny, met, deep, 72, N)


LAYERS = dict(
    paint=paint, metal=metal, leather=lambda: from_scan('leather', 'brown_leather', 1.1, .58, 1.25, 31, .03, .14),
    cloth=lambda: from_scan('cloth', 'rough_linen', 1.0, .88, 1.0, 32, 0), bakelite=bakelite, trim=trim,
)
HERE = Path(__file__).parent
TEAMS = [p.stem[8:] for p in sorted(HERE.glob('letters_*.py'))]
if __name__ == '__main__':
    want = sys.argv[2:] or [*LAYERS, *TEAMS]
    if len(want) == 1:
        name = want[0]
        if name in LAYERS:
            LAYERS[name]()
        else:
            print_sheet(name)
        if LABELS:
            (HERE / ('labels.json' if name == 'trim' else f'labels_{name}.json')).write_text(json.dumps(LABELS, indent=0))
    else:
        jobs = [subprocess.Popen([sys.executable, __file__, sys.argv[1], w]) for w in want]
        if any(j.wait() for j in jobs):
            raise SystemExit('a layer failed')
        print('all', sum(f.stat().st_size for f in OUT.glob('*.webp')) // 1024, 'KB')
