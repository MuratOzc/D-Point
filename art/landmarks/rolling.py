"""City, rolling mill: steel frames, roof trusses, crane rails and a bridge crane with its hook, louvred vent on what is left of the ridge, gutters and torn sheets."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lib import IRON, Frame, Kit, M
from low import STEEL, UP, bar, monitor

DARK, YELLOW, SHEET = M('zinc', 0x4a3a34, 0.6), M('paint', 0xc99a22, 0.85), M('corrugated_rust', k=0.8)
RISE, STEP = 4.4 / 12, 36 / 7


def slope(z):
    return 12.4 - abs(z) * RISE


def frames(k):
    """A truss every ten metres; each half hangs on its own piece of roof."""
    if k.lod == 2:
        return
    for i in range(-6, 8, 2):
        x = STEP * i - (0.4 if i else -0.4)
        for e in (-1, 1):
            for z0, z1 in ((0.0, 4.0), (4.0, 8.0), (8.0, 11.8)):
                with k.piece('truss', (x, slope((z0 + z1) / 2), e * (z0 + z1) / 2)):
                    a, b, c, d = (x, 8.1, e * z0), (x, 8.1, e * z1), (x, slope(z0) - 0.2, e * z0), (x, slope(z1) - 0.2, e * z1)
                    bar(k, a, b, 0.18, DARK)
                    bar(k, c, d, 0.2, DARK)
                    bar(k, a, c, 0.12, DARK)
                    if z1 < 11 and k.lod == 0:
                        bar(k, b, c, 0.1, DARK)


def rails(k, f):
    """Posts and the crane rail on the inside of a long wall."""
    n = 11
    c = f.length / n
    for i in range(n if k.lod < 2 else 0):
        a = c * i
        with k.piece('rail', f.at(a + c / 2, 7.2, -0.05)):
            k.box(f, (a, a + c), (6.5, 6.95), (-0.75, -0.45), STEEL)
            k.box(f, (a, a + c), (7.8, 8.05), (0, 0.3), DARK)
        if not any(o['kind'] == 'passage' and o['s0'] < a < o['s1'] for o in f.openings):
            with k.piece('post', f.at(a, 3.3, -0.3)):
                k.box(f, (a - 0.16, a + 0.16), (0, 6.5), (-0.5, -0.02), STEEL, foot=False)
                k.solid(f, (a - 0.16, a + 0.16), (0, 6.5), (-0.5, -0.14), 'sheet')
            with k.piece('strip', f.at(max(a, 0.3), 3.4, -0.05)):
                k.box(f, (a - 0.12, a + 0.12), (0, 7.8), (0, 0.16), DARK, foot=False)


def crane(k):
    if k.lod == 2:
        return
    x = 10.3
    with k.piece('crane', (x, slope(2.0), 2.0)):
        for q in (-0.8, 0.8):
            bar(k, (x + q, 7.35, -11.4), (x + q, 7.35, 11.4), 0.75, YELLOW, 0.3)
        for e in (-1, 1):
            k.block(Frame((x, 6.95, e * 11.35), *UP), 2.6, 0.45, 0.4, STEEL)
        k.block(Frame((x, 7.72, 3.0), *UP), 1.9, 0.6, 1.5, STEEL)
        for q in (-0.15, 0.15):
            bar(k, (x + q, 7.7, 3.0), (x + q, 5.3, 3.0), 0.05, IRON)
        k.block(Frame((x, 4.75, 3.0), *UP), 0.55, 0.6, 0.35, YELLOW)
        k.block(Frame((x - 1.6, 5.5, -9.6), *UP), 1.2, 1.6, 1.3, SHEET)
        bar(k, (x, 4.75, 3.0), (x, 4.35, 3.0), 0.12, IRON)


def build(k):
    frames(k)
    rails(k, k.wall(0))
    rails(k, k.wall(1))
    crane(k)
    monitor(k, STEP * 0.5 - 0.2, STEP * 6.5, 6, 12.4, 2.6, 1.0, M('orna', k=0.6), SHEET, 0.35, 0.6, DARK)
    monitor(k, -STEP * 4, -STEP * 3, 1, 12.4, 2.6, 1.0, M('orna', k=0.6), SHEET, 0.35, 0.6, DARK)
    for x, z in ((-18, 6), (7.7, 2), (23.1, 6), (2.6, -6), (18, -6), (-23.1, -6)):
        e = 1 if z > 0 else -1
        with k.piece('flue', (x, slope(z), z)):
            k.lathe(Frame((x, slope(z) - 0.12, z), *UP), [(0.45, 0), (0.45, 1.7), (0.75, 1.75), (0.0, 2.3)], k.n(9, 6, 4), STEEL, lid=False, smooth=40)


if __name__ == '__main__':
    Kit('rolling', 'city').finish(build)
