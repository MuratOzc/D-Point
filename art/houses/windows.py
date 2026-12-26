"""Sheets w1 to w3: what sits inside a window opening. blender -b --factory-startup -P art/houses/windows.py -- <raw folder> [sheet ...]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kitlib import Sheet, WANT


def hinge(s, x, y, m='paint'):
    s.rod((x, y - 0.035, 0.004), (x, y + 0.035, 0.004), 0.0065, m, 10)
    for e in (-1, 1):
        s.ball((x, y + e * 0.04, 0.004), 0.007, m, n=5)


def boarded(s, x0, x1, y0, y1, z, n, seed_turn=5):
    h = (y1 - y0) / n
    for i in range(n):
        t = s.r.uniform(-seed_turn, seed_turn)
        s.box(x0 - s.r.uniform(-0.02, 0.05), x1 + s.r.uniform(-0.02, 0.05), y0 + h * i + 0.012, y0 + h * (i + 1) - 0.012, z, z + 0.022, 'wood', 0.002, turn=t)
        for x in (x0 + 0.03, x1 - 0.03):
            s.ball((x, y0 + h * (i + 0.5), z + 0.022), 0.006, 'iron', (1, 1, 0.4), 5)


def casement(s, w, h, leaves=2, rows=3, transom=0.0, glass=(), frame=0.05, paint='paint', open_=0):
    """Timber window: frame, leaves that sit back in it, bars, weather boards, hinges. glass = (chance broken, chance gone, chance boarded)."""
    r, f = s.r, frame
    s.box(0, w, h - f, h, -0.07, 0, paint)
    s.box(0, w, 0, f, -0.07, 0.004, paint)
    s.box(0, f, f, h - f, -0.07, 0, paint)
    s.box(w - f, w, f, h - f, -0.07, 0, paint)
    parts = [(f, h - f, rows)]
    if transom:
        y = h - f - transom
        s.box(f, w - f, y - 0.03, y + 0.03, -0.07, 0.008, paint)
        s.profile([(0.0, y - 0.012), (0.03, y - 0.018), (0.03, y - 0.004), (0.0, y + 0.018)], f, w - f, paint)
        parts = [(f, y - 0.03, rows), (y + 0.03, h - f, 1)]
    lw = (w - 2 * f) / leaves
    for y0, y1, n in parts:
        low = y0 < 0.1
        for i in range(leaves):
            a, b, st, tr, br = f + lw * i + 0.002, f + lw * (i + 1) - 0.002, 0.046, 0.046, 0.075 if low else 0.046
            zb, zf = -0.06, -0.012
            s.box(a, a + st, y0 + 0.002, y1 - 0.002, zb, zf, paint)
            s.box(b - st, b, y0 + 0.002, y1 - 0.002, zb, zf, paint)
            s.box(a + st, b - st, y1 - tr, y1 - 0.002, zb, zf, paint)
            s.box(a + st, b - st, y0 + 0.002, y0 + br, zb, zf, paint)
            if low:
                s.profile([(zf, y0 + 0.016), (zf + 0.02, y0 + 0.018), (zf + 0.026, y0 + 0.026), (zf + 0.02, y0 + 0.036), (zf, y0 + 0.062)], a + 0.012, b - 0.012, paint, ends=False)
            gx0, gx1, gy0, gy1, z = a + st, b - st, y0 + br, y1 - tr, -0.04
            for e in ((gx0, gx0 + 0.007, gy0, gy1), (gx1 - 0.007, gx1, gy0, gy1), (gx0, gx1, gy0, gy0 + 0.007), (gx0, gx1, gy1 - 0.007, gy1)):
                s.box(*e, z, zf - 0.012, paint, 0.002)
            for k in range(1, n):
                y = gy0 + (gy1 - gy0) * k / n
                s.box(gx0, gx1, y - 0.011, y + 0.011, z - 0.012, zf - 0.004, paint, 0.004)
            for k in range(n):
                p0, p1 = gy0 + (gy1 - gy0) * k / n + (0.011 if k else 0), gy0 + (gy1 - gy0) * (k + 1) / n - (0.011 if k < n - 1 else 0)
                t, c = r.random(), list(glass) + [0, 0, 0]
                state = 'broken' if t < c[0] else 'gone' if t < c[0] + c[1] else 'whole'
                s.pane(gx0, gx1, p0, p1, z, state)
                if state != 'whole' and r.random() < c[2]:
                    boarded(s, gx0 - 0.02, gx1 + 0.02, p0 - 0.01, p1 + 0.01, zf, max(1, round((p1 - p0) / 0.14)))
        for i in range(1, leaves):
            x = f + lw * i
            s.box(x - 0.02, x + 0.02, y0 + 0.004, y1 - 0.004, -0.02, 0.004, paint, 0.006)
        for x in (f, w - f):
            for y in ((y0 + 0.16, y1 - 0.16) if y1 - y0 < 1 else (y0 + 0.16, (y0 + y1) / 2, y1 - 0.16)):
                hinge(s, x, y, paint)


def steel(s, w, h, cols, rows, glass):
    """Factory window: rolled steel bars, small panes, a tilting part."""
    f = 0.035
    for b in ((0, w, h - f, h), (0, w, 0, f), (0, f, f, h - f), (w - f, w, f, h - f)):
        s.box(*b, -0.05, 0, 'steel', 0.002)
    cw, ch = w / cols, h / rows
    for i in range(1, cols):
        s.box(cw * i - 0.011, cw * i + 0.011, f, h - f, -0.045, -0.006, 'steel', 0.002)
    for j in range(1, rows):
        s.box(f, w - f, ch * j - 0.009, ch * j + 0.009, -0.045, -0.01, 'steel', 0.002)
    t = 0.022
    x0, x1, y0, y1 = cw + 0.004, 2 * cw - 0.004, ch * (rows - 2) + 0.004, ch * (rows - 1) - 0.004
    for b in ((x0, x1, y1 - t, y1), (x0, x1, y0, y0 + t), (x0, x0 + t, y0, y1), (x1 - t, x1, y0, y1)):
        s.box(*b, -0.04, 0.012, 'steel', 0.002)
    for i in range(cols):
        for j in range(rows):
            q = s.r.random()
            s.pane(cw * i + 0.009, cw * (i + 1) - 0.009, ch * j + 0.007, ch * (j + 1) - 0.007, -0.03, 'broken' if q < glass[0] else 'gone' if q < sum(glass) else 'whole')


def shop(s, w, h):
    """Shop front: panelled base, big panes between slim posts, lights above a rail."""
    f, base, top = 0.09, 0.42, 0.5
    s.box(0, w, 0, base, -0.12, -0.02, 'paint')
    s.profile([(-0.02, base - 0.05), (0.03, base - 0.045), (0.05, base - 0.025), (0.05, base), (-0.03, base + 0.012)], 0, w, 'paint')
    s.box(0, w, 0, 0.09, -0.02, 0.015, 'paint2')
    n = 3
    pw = (w - f) / n
    for i in range(n):
        a, b = f + pw * i, pw * (i + 1)
        for e in ((a + 0.04, b - 0.04, 0.13, 0.16), (a + 0.04, b - 0.04, base - 0.1, base - 0.07), (a + 0.04, a + 0.07, 0.16, base - 0.1), (b - 0.07, b - 0.04, 0.16, base - 0.1)):
            s.box(*e, -0.02, 0.002, 'paint', 0.008)
        s.box(a + 0.1, b - 0.1, 0.185, base - 0.125, -0.02, -0.004, 'paint', 0.012)
    for i in range(n + 1):
        x = pw * i
        s.box(x, x + f, base, h, -0.1, 0.0, 'paint', 0.006)
        s.box(x + 0.025, x + f - 0.025, base + 0.1, h - top - 0.05, 0, 0.012, 'paint', 0.005)
        s.box(x - 0.008, x + f + 0.008, base + 0.01, base + 0.08, 0, 0.018, 'paint', 0.004)
    y = h - top
    s.profile([(-0.06, y - 0.03), (0.012, y - 0.026), (0.03, y - 0.006), (0.03, y + 0.012), (0.012, y + 0.03), (-0.06, y + 0.03)], 0, w, 'paint')
    s.box(0, w, h - 0.07, h, -0.1, 0.006, 'paint')
    for i in range(n):
        a, b = pw * i + f, pw * (i + 1)
        s.pane(a, b, base + 0.01, y - 0.03, -0.05)
        for e in ((a, a + 0.02, base, y - 0.03), (b - 0.02, b, base, y - 0.03), (a, b, y - 0.05, y - 0.03), (a, b, base, base + 0.03)):
            s.box(*e, -0.05, -0.018, 'paint', 0.004)
        m = (a + b) / 2
        s.box(m - 0.014, m + 0.014, y + 0.03, h - 0.07, -0.06, -0.02, 'paint', 0.004)
        for c, d in ((a, m - 0.014), (m + 0.014, b)):
            s.pane(c, d, y + 0.03, h - 0.07, -0.05)


def louvre(s, w, h):
    f = 0.07
    for b in ((0, w, h - f, h), (0, w, 0, f), (0, f, f, h - f), (w - f, w, f, h - f)):
        s.box(*b, -0.1, 0, 'paint2')
    s.mesh([(f, f, -0.12), (w - f, f, -0.12), (w - f, h - f, -0.12), (f, h - f, -0.12)], [(0, 1, 2, 3)], 'hole')
    n = round((h - 2 * f) / 0.105)
    for i in range(n):
        y = f + (h - 2 * f) * i / n
        a, b = (y - 0.012, -0.015), (y + 0.11, -0.085)
        s.mesh([(f, a[0], a[1]), (w - f, a[0], a[1]), (w - f, b[0], b[1]), (f, b[0], b[1]), (f, a[0] - 0.012, a[1] - 0.006), (w - f, a[0] - 0.012, a[1] - 0.006)], [(0, 1, 2, 3), (4, 5, 1, 0)], 'paint2')


def barred(s, w, h):
    casement(s, w, h, 1, 2, glass=(0.4, 0.1))
    for i in range(1, 5):
        s.rod((w * i / 5, 0.0, 0.05), (w * i / 5, h, 0.05), 0.009, 'rust', 10)
    for y in (h * 0.3, h * 0.7):
        s.box(0, w, y - 0.012, y + 0.012, 0.042, 0.05, 'rust', 0.002)


def w1():
    s = Sheet('w1', 2.3, seed=3)
    casement(s.item('casement_a', 0.02, 0.02, 1.0, 1.4), 1.0, 1.4)
    casement(s.item('casement_b', 1.08, 0.02, 1.0, 1.4), 1.0, 1.4, glass=(0.4, 0.15, 0.35), paint='paint2')
    casement(s.item('small_a', 0.02, 1.47, 0.73, 0.78), 0.73, 0.78, 2, 2)
    barred(s.item('small_b', 0.78, 1.47, 0.73, 0.78), 0.73, 0.78)
    casement(s.item('small_c', 1.54, 1.47, 0.73, 0.78), 0.73, 0.78, 1, 2, glass=(0.5, 0.2), paint='paint2')
    return s


def w2():
    s = Sheet('w2', 2.42, seed=8)
    casement(s.item('tall_a', 0.02, 0.02, 1.1, 1.95), 1.1, 1.95, 2, 3, 0.46)
    casement(s.item('tall_b', 1.16, 0.02, 1.1, 1.95), 1.1, 1.95, 2, 3, 0.46, glass=(0.4, 0.2, 0.4), paint='paint2')
    return s


def w3():
    s = Sheet('w3', 3.7, seed=5)
    shop(s.item('shop_a', 0.02, 0.02, 2.6, 2.2), 2.6, 2.2)
    casement(s.item('wide_a', 0.02, 2.26, 1.7, 1.4), 1.7, 1.4, 3, 1, 0.36)
    casement(s.item('wide_b', 1.76, 2.26, 1.7, 1.4), 1.7, 1.4, 3, 1, 0.36, glass=(0.35, 0.2, 0.3), paint='paint2')
    louvre(s.item('louvre_a', 2.66, 0.02, 1.0, 1.8), 1.0, 1.8)
    return s


def w4():
    s = Sheet('w4', 2.12, seed=11)
    steel(s.item('steel_a', 0.01, 0.01, 2.1, 1.72), 2.1, 1.72, 3, 4, (0.12, 0.08))
    return s


for f in (w1, w2, w3, w4):
    if not WANT or f.__name__ in WANT:
        f().render()
