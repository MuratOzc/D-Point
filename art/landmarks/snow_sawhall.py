"""Snow, saw hall: timber frame, crossed braces, snowed hoods over the gates, louvred vent along the ridge, dust cyclone on the roof, a saw blade on each gable, roof trusses and a belt shaft inside."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M, arc
from low import STEEL, UP, bar, brace, cyclone, gable, hood, ladder, lamp, monitor

SNOW, POST, TAR, BLADE = M('stucco', 0xcfe0ff, 1.4), M('timber', 0x8f7c68, 0.85), M('timber', 0x77624e, 0.75), M('zinc', 0xaeb4b8, 1.0)
LEATHER = M('timber', 0x4a3324, 0.6)


def frame(k, f, posts, braces):
    n = f.length
    if k.lod < 2:
        for a, b in zip(posts, posts[1:]):
            with k.piece('plate', f.at((a + b) / 2, 4.8, -0.05)):
                k.box(f, (a, b), (4.62, 4.84), (0, 0.14), POST)
        for s in posts:
            with k.piece('post', f.at(min(max(s, 0.3), n - 0.3), 2.0, -0.05)):
                k.box(f, (s - 0.13, s + 0.13), (0, 4.62), (0, 0.18), POST, foot=False)
    if k.lod == 0:
        for a, b in braces:
            with k.piece('brace', f.at((a + b) / 2, 2.0, -0.05)):
                brace(k, f, a, b, 0.25, 4.55, TAR, 0.18, 0.09)


def blade(k, f, s, y, r):
    """A worn-out circular saw as the sign of the mill, two logs crossed behind it."""
    with k.piece('blade', f.at(s, y, -0.05)):
        g = f.sub(s, y)
        for e in (-1, 1) if k.lod < 2 else ():
            a = math.radians(38)
            k.tube([g.at(-e * math.cos(a) * r * 1.6, -math.sin(a) * r * 1.6, 0.14), g.at(e * math.cos(a) * r * 1.6, math.sin(a) * r * 1.6, 0.14)], 0.14, k.n(7, 5), POST, caps=k.lod == 0)
        n = k.n(26, 14, 8)
        rim = []
        for i in range(n):
            t = 2 * math.pi * i / n
            rim += [(math.cos(t) * r * 0.88, math.sin(t) * r * 0.88), (math.cos(t + 0.06) * r, math.sin(t + 0.06) * r)] if k.lod < 2 else [(math.cos(t) * r, math.sin(t) * r)]
        k.prism(g, rim, (0.3, 0.35), BLADE, smooth=5)
        if k.lod == 0:
            k.prism(g, arc(0, 0, r * 0.2, 0, 360, 10)[:-1], (0.35, 0.42), IRON)


def inside(k):
    """Trusses, and the shaft that once drove the saws, with wheels and belts."""
    if k.lod == 2:
        return
    at = (-14, -8.4, -2.8, 2.8, 8.4, 14)
    for x in at:
        with k.piece('truss', (x + 0.3, 6.9, 2.6)):
            for e in (-1, 1):
                bar(k, (x, 4.85, 0), (x, 4.85, e * 6.3), 0.24, POST)
                bar(k, (x, 4.95, e * 6.2), (x, 8.25, e * 0.1), 0.2, POST)
                if k.lod == 0:
                    bar(k, (x, 4.95, e * 0.1), (x, 6.7, e * 3.0), 0.16, POST)
            bar(k, (x, 4.85, 0), (x, 8.3, 0), 0.2, POST)
    for a, b in zip(at, at[1:]):
        with k.piece('shaft', ((a + b) / 2, 8.2, 0.4)):
            bar(k, (a, 4.45, 0.9), (b, 4.45, 0.9), 0.09, STEEL)
            c, r = (a + b) / 2, 0.45
            k.lathe(Frame((c - 0.1, 4.45, 0.9), (0, 0, -1), (1, 0, 0), (0, -1, 0)), [(r, 0), (r, 0.22)], k.n(12, 7), IRON, smooth=60)
            if k.lod == 0:
                for e in (-1, 1):
                    k.sheet([(c - 0.08, 4.45 + e * 0.2, 0.9 - r), (c + 0.1, 4.45 + e * 0.2, 0.9 - r), (c + 0.1, 3.55, -2.2 + e * 0.12), (c - 0.08, 3.55, -2.2 + e * 0.12)], [[0, 1, 2, 3]], LEATHER, both=True)
                for x in (a + 0.1, b - 0.1):
                    bar(k, (x, 4.8, 0.9), (x, 4.45, 0.9), 0.08, IRON)


def build(k):
    w = [k.wall(i) for i in range(4)]
    frame(k, w[0], [0.13, 4.8, 9.6, 13.2, 17.0, 19.9, 24.8, 28.6, 30.7, 35.87], ((9.8, 13.0), (17.2, 19.7)))
    frame(k, w[2], [0.13, 6.3, 12.2, 18.0, 23.8, 29.6, 35.87], ((5.0, 6.2), (11.0, 12.1), (18.2, 19.3), (23.9, 25.1)))
    for f in (w[1], w[3]):
        frame(k, f, [0.13, 3.8, 9.2, 12.87], ((0.4, 3.6), (9.4, 12.6)))
        hood(k, f, 4, 9, 4.15, SNOW, POST)
        gable(k, f, 6.5, 5.0, 3.6, POST, 0.14, 0.26, 0.7, cap=SNOW)
        blade(k, f, 6.5, 6.55, 0.95)
    for a, b in ((5.1, 9.3), (20.2, 24.4)):
        hood(k, w[0], a, b, 3.95, SNOW, POST)
    monitor(k, -13, 9, 4, 8.6, 1.7, 0.75, M('orna'), SNOW, posts=POST)
    with k.piece('cyclone', (13.2, 7.2, 2.6)):
        g = Frame((13.2, 7.1, 2.6), *UP)
        cyclone(k, g, 0.85)
        if k.lod < 2:
            k.tube([g.at(-0.7, 3.4, 0.5), g.at(-2.2, 3.4, 0.5), g.at(-3.0, 2.7, 0.3), g.at(-3.4, -0.1, 0.0)], 0.27, k.n(8, 5), STEEL)
    with k.piece('ladder', w[0].at(35.0, 4.5, -0.05)):
        ladder(k, w[0], 35.0, 0.3, 4.9, POST, 0.25)
    for s in (11.4, 26.7):
        with k.piece('lamp', w[0].at(s, 4.3, -0.05)):
            lamp(k, w[0], s, 4.2)
    inside(k)


if __name__ == '__main__':
    Kit('snow_sawhall', 'snow').finish(build)
