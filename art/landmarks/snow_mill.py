"""Snow, washery of the mine (site A): timber frame, head house with hoist on the top roof, roof lights, chimney pipes, bins with chutes, stairs outside, gate canopies."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import bar, brace, climb, flight, rail

SNOW, BEAM, PLANK, STEEL, RUST = M('stucco', 0xcfe0ff, 1.4), M('timber', 0xd8c8b0, 0.9), M('boards', slot='wall', k=1.1), M('zinc', 0x6b5248, 0.6), M('corrugated_rust', k=0.9)
UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
TERRACES = ((-9.0, 16.8), (-0.2, 12.3), (8.6, 8.0), (17.4, 4.4))


def roof_at(i, z):
    front, eave = TERRACES[i]
    return eave + (front - z) / 8.8 * 2.2 + 0.3


def frames(k, f, top):
    """Posts between the windows and girts at the floors."""
    lv, n = [y for y in f.levels if y < top + 0.1], f.length
    for j, (y0, y1) in enumerate(zip(lv, lv[1:])):
        for a, b in ((0, n / 2), (n / 2, n)) if n < 12 else ((0, n / 3), (n / 3, n * 2 / 3), (n * 2 / 3, n)):
            with k.piece('frame', f.at((a + b) / 2, y0 + 3.3, -0.08)):
                k.box(f, (a, b), (y1 - 0.14, y1 + 0.14), (0, 0.16), BEAM)
                k.box(f, (a, a + 0.26), (y0, y1 - 0.14), (0, 0.13), BEAM, foot=False)
                if b == n:
                    k.box(f, (b - 0.26, b), (y0, y1 - 0.14), (0, 0.13), BEAM, foot=False)
                if n < 12 and j and k.lod == 0:
                    brace(k, f, a + 0.26, a + 1.55, y0 + 0.14, y1 - 0.14, BEAM, 0.18, 0.09, both=False)


def head_house(k):
    """Boxes with ore came up here; it stands above everything else."""
    x0, x1, z0, z1, y0, y1 = -3.2, 3.2, -17.0, -11.4, 17.2, 22.6
    with k.piece('head', (0.0, roof_at(0, -14) - 0.4, -14.2)):
        g = Frame(((x0 + x1) / 2, 0, (z0 + z1) / 2), *UP)
        w, d = x1 - x0, z1 - z0
        k.box(g, (-w / 2, w / 2), (y0, y1), (-d / 2, d / 2), PLANK, foot=False)
        for q, (a, b) in enumerate(((w, d), (d, w), (w, d), (d, w))):
            h = g.sub(0, 0, 0, q * 90).sub(0, 0, b / 2)
            for s in (-a / 2, a / 2 - 0.24):
                k.box(h, (s, s + 0.24), (y0, y1), (0, 0.1), BEAM, foot=False)
            if k.lod == 2:
                continue
            k.box(h, (-a / 2, a / 2), (y1 - 0.5, y1 - 0.24), (0, 0.1), BEAM)
            for s in (-a / 4 - 0.1, a / 4 + 0.1):
                k.box(h, (s - 0.62, s + 0.62), (y0 + 2.9, y0 + 4.3), (0, 0.08), BEAM)
                k.box(h, (s - 0.5, s + 0.5), (y0 + 3.02, y0 + 4.18), (0, 0.1), M('zinc', 0x46535d, 0.7))
            brace(k, h, -a / 2 + 0.24, a / 2 - 0.24, y0 + 0.6, y0 + 2.7, BEAM, 0.18, 0.08)
        top, half = y1 + 1.9, d / 2 + 0.6
        for e in (-1, 1):
            q = [(-w / 2 - 0.6, y1 - 0.15, e * half), (w / 2 + 0.6, y1 - 0.15, e * half), (w / 2 + 0.6, top, 0), (-w / 2 - 0.6, top, 0)]
            lo = [g.at(*p) for p in q]
            hi = [p + (0, 0.34, 0) for p in lo]
            face = [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [7, 4, 0, 3]]
            k.sheet(hi + lo, face if e > 0 else [f[::-1] for f in face], SNOW, smooth=60)
            k.sheet(lo, [[3, 2, 1, 0]] if e > 0 else [[0, 1, 2, 3]], BEAM)
        for e in (-1, 1):
            h = g.sub(0, 0, 0, 90 * e).sub(0, 0, w / 2)
            k.prism(h, [(-d / 2, y1), (d / 2, y1), (0, top - 0.05)], (0, 0.02), PLANK)
        if k.lod < 2:
            bar(k, g.at(0, top - 0.45, 0), g.at(w / 2 + 2.0, top - 0.45, 0), 0.24, BEAM)
            bar(k, g.at(w / 2 + 1.6, top - 0.5, 0), g.at(w / 2 + 1.6, y0 + 1.6, 0), 0.05, IRON)
            k.box(g, (w / 2 + 1.4, w / 2 + 1.8), (y0 + 1.1, y0 + 1.6), (-0.18, 0.18), IRON)


def roof_light(k, i, x, long):
    """A long raised skylight that follows a terrace."""
    front, _ = TERRACES[i]
    z = front - 3.4
    y = roof_at(i, z)
    with k.piece('light', (x, y - 0.6, z)):
        g = Frame((x, y - 0.35, z), *UP)
        k.box(g, (-long / 2, long / 2), (0, 1.25), (-0.7, 0.7), BEAM, foot=False)
        k.box(g, (-long / 2 + 0.15, long / 2 - 0.15), (0.55, 1.12), (0, 0.72), M('zinc', 0x46535d, 0.7))
        k.box(g, (-long / 2 - 0.2, long / 2 + 0.2), (1.25, 1.5), (-0.95, 1.0), SNOW, taper=0.08)
        for j in range(round(long / 0.8) if k.lod == 0 else 0):
            s = -long / 2 + 0.55 + j * 0.8
            k.box(g, (s - 0.04, s + 0.04), (0.55, 1.12), (0.7, 0.76), BEAM, foot=False)


def pipe(k, i, x, z, h, r):
    y = roof_at(i, z)
    with k.piece('pipe', (x, y - 0.6, z)):
        g = Frame((x, y - 0.4, z), *UP)
        n = k.n(8, 6, 4)
        k.lathe(g, [(r, 0), (r, h)], n, STEEL, lid=False, smooth=60)
        k.lathe(g, [(r * 1.05, h - 0.05), (r * 1.9, h), (0, h + r * 1.6)], n, STEEL, lid=False, smooth=30)
        if k.lod == 0:
            for t in (0.4, 2.5, 4.6):
                bar(k, g.at(0, h * 0.7), g.at(math.cos(t) * h * 0.45, 0.35, math.sin(t) * h * 0.45), 0.03, IRON)


def bins(k, f):
    """Hoppers for the washed ore, high enough for a lorry below."""
    for s in (1.6, 4.4, 7.2):
        with k.piece('bin', f.at(s, 7.0 if f.levels[-1] > 9 else 6.6, -0.08)):
            g = f.sub(s, 0)
            c = [g.at(x, y, d) for x, y, d in ((-1.15, 8.0, 0), (1.15, 8.0, 0), (1.15, 8.0, 1.5), (-1.15, 8.0, 1.5), (-1.15, 6.4, 0), (1.15, 6.4, 0), (1.15, 6.4, 1.5), (-1.15, 6.4, 1.5), (-0.32, 4.7, 0.6), (0.32, 4.7, 0.6), (0.32, 4.7, 1.2), (-0.32, 4.7, 1.2), (-0.32, 4.1, 0.7), (0.32, 4.1, 0.7), (0.32, 4.1, 1.3), (-0.32, 4.1, 1.3))]
            faces = [[a + 4 + i, a + 4 + j, a + j, a + i] for a in (0, 4, 8) for i, j in ((3, 2), (2, 1), (0, 3))] + [[a + 4, a, a + 1, a + 5] for a in (4, 8)] + [[0, 3, 2, 1], [12, 13, 14, 15]]
            k.sheet(c, faces, RUST, smooth=10)
            k.box(g, (-1.22, 1.22), (7.2, 7.38), (0, 1.57), BEAM)
            if k.lod < 2:
                for e in (-1.05, 1.05):
                    bar(k, g.at(e, 5.0, 0.02), g.at(e, 6.6, 1.42), 0.18, BEAM)
                k.box(g, (-1.3, 1.3), (8.0, 8.22), (0, 1.66), SNOW)


def canopies(k, f):
    for a, b in ((3.2, 7.8), (14.2, 18.8)) if k.lod < 2 else ():
        with k.piece('canopy', f.at(a - 0.4, 3.0, -0.2)):
            lo = [f.at(a, 3.45, 1.5), f.at(b, 3.45, 1.5), f.at(b, 4.0, 0), f.at(a, 4.0, 0)]
            hi = [p + (0, 0.2, 0) for p in lo]
            k.sheet(hi + lo, [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [7, 4, 0, 3]], SNOW, smooth=60)
            k.sheet(lo, [[3, 2, 1, 0]], RUST)
            for s in (a + 0.2, b - 0.2):
                bar(k, f.at(s, 2.3, 0.02), f.at(s, 3.4, 1.35), 0.16, BEAM)


def way_up(k, f):
    """Stairs on the back, a landing at every floor."""
    if k.lod == 2:
        return
    lv, d = f.levels, 0.85
    for j, (y0, y1) in enumerate(zip(lv[:-1], lv[1:-1])):
        a, b = (3.6, 9.6) if j % 2 == 0 else (9.6, 3.6)
        with k.piece('stairs', f.at(6.6, y0 + 3.4, -0.08)):
            flight(k, f.at(a, y0, d), f.at(b, y1, d), 0.95, f.z, BEAM, 0.35)
            e = 1 if b > a else -1
            x0, x1 = sorted((b, b + e * 1.3))
            k.box(f, (x0, x1), (y1 - 0.08, y1 + 0.04), (0, 1.4), BEAM)
            rail(k, [f.at(b + e * 1.3, y1, 0.05), f.at(b + e * 1.3, y1, 1.36), f.at(b, y1, 1.36)], 1.05, BEAM, 1.3, 0.07)
            bar(k, f.at((x0 + x1) / 2, y1 - 1.3, 0.02), f.at((x0 + x1) / 2, y1 - 0.06, 1.2), 0.14, BEAM)
            if not j:
                climb(k, f, (a, y0), (b, y1), d, 0.95, 'timber')


def build(k):
    w = [k.wall(i) for i in range(13)]
    for i, top in ((1, 16.8), (2, 16.8), (3, 16.8), (5, 12.3), (6, 12.3), (8, 8), (9, 8)) if k.lod < 2 else ():
        frames(k, w[i], top)
    head_house(k)
    bins(k, w[5])
    canopies(k, w[10])
    way_up(k, w[2])
    for i, x, long in ((1, -5.4, 7.0), (1, 5.4, 7.0), (2, -5.4, 7.0), (2, 5.4, 7.0), (3, 0.0, 6.0)):
        roof_light(k, i, x, long)
    for i, x, z, h, r in ((0, -7.5, -14.5, 5.2, 0.32), (1, 9.0, -6.6, 4.2, 0.26), (2, 0.0, 2.6, 3.2, 0.24), (3, 8.6, 12.0, 3.0, 0.22)):
        pipe(k, i, x, z, h, r)


if __name__ == '__main__':
    Kit('snow_mill', 'snow').finish(build)
