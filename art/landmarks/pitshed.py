"""Valley, shed at the quarry: steel posts, sliding door with rail and warning stripes, hoist beam, vent along the ridge, dust pipe with a cyclone, roof lights, patched sheets, ladder and lamps."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import PALE, PANE, STEEL, UP, bar, cyclone, gable, ladder, lamp, monitor

RUST, YELLOW, BLACK = M('corrugated_rust', k=0.9), M('paint', 0xd8a21c, 0.95), M('paint', 0x1c1b19, 0.7)
RISE = 2.4 / 6.5


def door(k, f):
    if k.lod < 2:
        for a, b in ((3.6, 8.0), (8.0, 12.0), (12.0, 16.0), (16.0, 20.4)):
            with k.piece('rail', f.at((a + b) / 2, 4.4, -0.04)):
                k.box(f, (a, b), (4.2, 4.42), (0, 0.4), STEEL)
    for i in range(2):
        a, b = 8.05 + i * 4, 11.95 + i * 4
        with k.piece('leaf', f.at(a + 2, 2.1, 0)):
            for y in (0.1, 2.05, 4.0) if k.lod < 2 else ():
                k.box(f, (a, b), (y, y + 0.16), (0, 0.12), STEEL)
            for s in (a, b - 0.16) if k.lod < 2 else ():
                k.box(f, (s, s + 0.16), (0.1, 4.16), (0, 0.12), STEEL, foot=False)
            if k.lod == 0:
                bar(k, f.at(a + 0.1, 0.2, 0.06), f.at(b - 0.1, 2.1, 0.06), 0.1, STEEL)
                bar(k, f.at(a + 0.1, 4.0, 0.06), f.at(b - 0.1, 2.15, 0.06), 0.1, STEEL)
                for s in (a + 0.7, b - 0.7):
                    k.lathe(Frame(f.at(s, 4.12, 0.12), f.x, f.z, -f.y), [(0.14, 0), (0.14, 0.12)], 8, IRON)
    for s in (7.55, 16.05):
        with k.piece('stripes', f.at(s + (-0.1 if s < 12 else 0.5), 2.0, -0.04)):
            n = (8, 4, 1)[k.lod]
            for i in range(n):
                y0, y1 = 4.2 * i / n, 4.2 * (i + 1) / n
                k.box(f, (s, s + 0.4), (y0, y1), (0, 0.2), YELLOW if i % 2 == 0 else BLACK, foot=False)
    with k.piece('beam', f.at(12, 5.6, -0.04)):
        k.box(f, (11.88, 12.12), (4.95, 5.25), (0, 1.9), YELLOW)
        if k.lod < 2:
            bar(k, f.at(12, 6.2, 0), f.at(12, 5.25, 1.7), 0.07, STEEL)
            k.block(f.sub(12, 4.5, 1.45), 0.36, 0.42, 0.3, STEEL)
            bar(k, f.at(12, 4.5, 1.45), f.at(12, 4.05, 1.45), 0.05, IRON)


def posts(k, f, at):
    for s in at if k.lod < 2 else ():
        with k.piece('post', f.at(min(max(s, 0.3), f.length - 0.3), 1.8, -0.04)):
            k.box(f, (s - 0.11, s + 0.11), (0, 4.5), (0, 0.16), STEEL, foot=False)
            k.box(f, (s - 0.22, s + 0.22), (0, 0.45), (0, 0.24), M('concrete', k=0.8), foot=False)


def windows(k, f):
    for o in f.openings if k.lod < 2 else ():
        if o['kind'] == 'strip':
            a, b = o['s0'], o['s1']
            with k.piece('frame', f.at((a + b) / 2, 3.9, -0.04)):
                k.box(f, (a - 0.12, b + 0.12), (o['y1'], o['y1'] + 0.12), (0, 0.45), RUST)
                k.box(f, (a - 0.12, b + 0.12), (o['y0'] - 0.12, o['y0']), (0, 0.14), STEEL)
                for s in (a - 0.12, b):
                    k.box(f, (s, s + 0.12), (o['y0'], o['y1']), (0, 0.1), STEEL)


def roof(k):
    """Roof lights and a few newer sheets, laid on the slopes."""
    for e in (-1, 1):
        q = math.hypot(6.5, 2.4)
        for x, t0, t1, w, m in ((-8.2, 0.2, 0.7, 1.6, PANE), (0.0, 0.2, 0.7, 1.6, PANE), (8.2, 0.2, 0.7, 1.6, PANE), (4.3 * e, 0.05, 0.5, 2.0, RUST), (-4.6 * e, 0.35, 0.78, 1.8, PALE)):
            if k.lod == 2:
                continue
            c = (t0 + t1) / 2
            with k.piece('sheet', (x + 0.3, 4.6 + 2.4 * c, e * 6.5 * (1 - c))):
                f = Frame((x, 4.6 + 2.4 * t0 + 0.03, e * 6.5 * (1 - t0)), (e, 0, 0), (0, 2.4 / q, -e * 6.5 / q), (0, 6.5 / q, e * 2.4 / q))
                h = (t1 - t0) * q
                k.box(f, (-w / 2, w / 2), (0, h), (0.0, 0.07), m)
                if m is PANE and k.lod == 0:
                    for s in (-w / 2, 0, w / 2 - 0.07):
                        k.box(f, (s, s + 0.07), (0, h), (0.06, 0.12), PALE)


def dust(k, f):
    """A pipe up the gable and a cyclone beside the ridge."""
    if k.lod < 2:
        with k.piece('pipe', f.at(6.5, 3.4, -0.04)):
            k.tube([f.at(6.5, 0.6, 0.35), f.at(6.5, 4.4, 0.35)], 0.24, k.n(8, 5), STEEL)
            for y in (1.4, 3.6):
                k.box(f, (6.15, 6.85), (y, y + 0.1), (0, 0.6), STEEL)
            k.solid(f, (6.24, 6.76), (0.6, 4.4), (0, 0.6), 'sheet')
        with k.piece('pipe', f.at(6.5, 5.6, -0.04)):
            k.tube([f.at(6.5, 4.4, 0.35), f.at(6.5, 7.6, 0.35), f.at(6.2, 8.4, -0.2), f.at(5.2, 8.9, -1.0)], 0.24, k.n(8, 5), STEEL)
    with k.piece('cyclone', (-10.4, 6.2, -2.4)):
        cyclone(k, Frame((-10.4, 6.1, -2.4), *UP), 0.7, STEEL, 1.1)


def build(k):
    w = [k.wall(i) for i in range(4)]
    door(k, w[0])
    posts(k, w[0], (0.12, 6.6, 17.4, 23.88))
    posts(k, w[2], (0.12, 8.1, 15.9, 23.88))
    for f in (w[1], w[3]):
        posts(k, f, (0.12, 5.4 if f is w[3] else 6.5, 12.88))
        gable(k, f, 6.5, 4.6, 2.4, RUST, 0.12, 0.2, 0.4)
    for f in w:
        windows(k, f)
    monitor(k, -7.5, 7.5, 3, 7.0, 1.5, 0.55, M('orna', k=0.7), RUST, posts=STEEL)
    roof(k)
    dust(k, w[3])
    with k.piece('ladder', w[1].at(11.9, 3.4, -0.04)):
        ladder(k, w[1], 11.9, 0.3, 5.4)
    if k.lod == 2:
        return
    with k.piece('board', w[0].at(20.4, 4.1, -0.04)):
        k.box(w[0], (18.6, 20.8), (3.72, 4.14), (0, 0.06), YELLOW)
        if k.lod == 0:
            k.box(w[0], (18.7, 20.7), (3.8, 4.06), (0.06, 0.07), BLACK)
    for s in (6.9, 17.0):
        with k.piece('lamp', w[0].at(s, 3.9, -0.04)):
            lamp(k, w[0], s, 4.0)


if __name__ == '__main__':
    Kit('pitshed', 'valley').finish(build)
