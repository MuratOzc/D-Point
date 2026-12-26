"""Paint sheets for the aircraft: unwraps the triangles of export.ts into side, top and bottom views and gives the painters of paints.py their texels."""
import json
import numpy as np
from scipy import ndimage

SIDE, TOP, BOTTOM = 0, 1, 2
PAD = 5


def lattice(seed):
    return np.random.default_rng(seed).random((32, 32, 32), np.float32)


LAT = lattice(7)


def noise(p):
    i = np.floor(p).astype(np.int32)
    f = (p - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    i &= 31
    j = (i + 1) & 31
    out = np.zeros(len(p), np.float32)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out += w * LAT[(j if a else i)[:, 0], (j if b else i)[:, 1], (j if c else i)[:, 2]]
    return out


def fbm(p, octaves=4):
    s, a, t = 0, 0.5, 0
    for o in range(octaves):
        s = s + a * noise(p * 2.03 ** o + 7.3 * o)
        t += a
        a *= 0.5
    return s / t


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255


def pack(sizes, side):
    """Skyline bottom-left with free rotation; returns [(x, y, swap)] or None."""
    order = sorted(range(len(sizes)), key=lambda i: -max(sizes[i]))
    sky = [(0, 0, side)]
    out = [None] * len(sizes)

    def fit(w, h):
        best = None
        for i, (x, _, _) in enumerate(sky):
            if x + w > side:
                break
            y, left, j = 0, w, i
            while left > 0:
                y = max(y, sky[j][1])
                left -= sky[j][2]
                j += 1
            if y + h <= side and (best is None or y + h < best[0]):
                best = (y + h, x, y)
        return best

    for i in order:
        w, h = sizes[i]
        a, b = fit(w, h), fit(h, w)
        if a is None and b is None:
            return None
        swap = a is None or (b is not None and b[0] < a[0])
        t, x, y = b if swap else a
        if swap:
            w, h = h, w
        out[i] = (x, y, swap)
        new = []
        for sx, sy, sw in sky:
            if sx + sw <= x or sx >= x + w:
                new.append((sx, sy, sw))
                continue
            if sx < x:
                new.append((sx, sy, x - sx))
            if sx + sw > x + w:
                new.append((x + w, sy, sx + sw - x - w))
        new.append((x, y + h, w))
        new.sort()
        sky = []
        for s in new:
            if sky and sky[-1][1] == s[1]:
                sky[-1] = (sky[-1][0], s[1], sky[-1][2] + s[2])
            else:
                sky.append(s)
    return out


class Skin:
    def __init__(self, src, ident, signed=(), size=2048):
        meta = json.load(open(f'{src}/{ident}.json'))
        self.id, self.size, self.names = ident, size, [s['name'] for s in meta['surfaces']]
        self.kinds = [s['kind'] for s in meta['surfaces']]
        t = np.fromfile(f'{src}/{ident}.skin.bin', np.float32).reshape(-1, 19)
        self.surf, v = t[:, 0].astype(int) - 1, t[:, 1:].reshape(-1, 3, 6)
        self.tp, self.tn = v[:, :, :3], v[:, :, 3:]
        self.solid = np.fromfile(f'{src}/{ident}.solid.bin', np.float32).reshape(-1, 3, 3)
        self.lines = meta['lines']
        self.signed = set(signed)
        self.layout()
        self.raster()
        self.seams()

    def layout(self):
        charts = []
        mean, mx = self.tn.mean(1), self.tp[:, :, 0].mean(1)
        for i, (name, kind) in enumerate(zip(self.names, self.kinds)):
            for view in {'body': (SIDE, TOP, BOTTOM), 'wing': (TOP, BOTTOM), 'fin': (SIDE,)}[kind]:
                both = view != SIDE and name in self.signed
                face = mean[:, 0] * np.where(mx < 0, -1, 1) if view == SIDE else mean[:, 1] * (1 if view == TOP else -1)
                if view == SIDE:
                    face = np.abs(mean[:, 0])
                pick = (self.surf == i) & (face > (0.2 if kind == 'body' else -2 if kind == 'fin' else 0)) & (both | (mx >= -1e-4))
                if not pick.any():
                    continue
                p = self.tp[pick]
                q = p[:, :, 1] if view == SIDE else p[:, :, 0]
                charts.append(dict(surf=i, view=view, both=both, tris=np.flatnonzero(pick), z0=p[:, :, 2].min(), z1=p[:, :, 2].max(), q0=q.min(), q1=q.max()))
        lo, hi, best = 10.0, 700.0, None
        for _ in range(22):
            k = (lo + hi) / 2
            at = pack([(int((c['z1'] - c['z0']) * k) + 2 * PAD + 1, int((c['q1'] - c['q0']) * k) + 2 * PAD + 1) for c in charts], self.size)
            if at:
                lo, best = k, (k, at)
            else:
                hi = k
        self.k, at = best
        for c, (x, y, swap) in zip(charts, at):
            c.update(x=x, y=y, swap=swap, w=int((c['z1'] - c['z0']) * self.k) + 2 * PAD + 1, h=int((c['q1'] - c['q0']) * self.k) + 2 * PAD + 1)
        self.charts, self.px = charts, 1 / self.k

    def to_px(self, c, z, q):
        """Pixel centres sit on whole numbers."""
        a, b = (z - c['z0']) * self.k + PAD, (q - c['q0']) * self.k + PAD
        return (c['x'] + b, c['y'] + a) if c['swap'] else (c['x'] + a, c['y'] + b)

    def raster(self):
        n = self.size
        self.pos, self.nor = np.zeros((n, n, 3), np.float32), np.zeros((n, n, 3), np.float32)
        self.sid, self.view = np.full((n, n), -1, np.int16), np.zeros((n, n), np.int8)
        self.hit = np.zeros((n, n), bool)
        for c in self.charts:
            p, m = self.tp[c['tris']], self.tn[c['tris']]
            x, y = self.to_px(c, p[:, :, 2], p[:, :, 1] if c['view'] == SIDE else p[:, :, 0])
            x0, x1 = np.ceil(x.min(1) - .51).astype(int), np.floor(x.max(1) + .51).astype(int)
            y0, y1 = np.ceil(y.min(1) - .51).astype(int), np.floor(y.max(1) + .51).astype(int)
            w, h = np.maximum(0, x1 - x0 + 1), np.maximum(0, y1 - y0 + 1)
            depth = [np.abs(p[:, :, 0]), p[:, :, 1], -p[:, :, 1]][c['view']].mean(1)
            order = np.argsort(depth, kind='stable')
            cnt = (w * h)[order]
            for part in np.array_split(order, max(1, int(cnt.sum() // 3_000_000) + 1)):
                m_ = w[part] * h[part]
                t = np.repeat(part, m_)
                r = np.arange(m_.sum()) - np.repeat(np.cumsum(m_) - m_, m_)
                gx, gy = x0[t] + r % w[t], y0[t] + r // w[t]
                ax, ay, bx, by, cx, cy = x[t, 0], y[t, 0], x[t, 1], y[t, 1], x[t, 2], y[t, 2]
                area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
                ok = np.abs(area) > 1e-6
                inv = 1 / np.where(ok, area, 1)
                u = ((bx - gx) * (cy - gy) - (cx - gx) * (by - gy)) * inv
                v = ((cx - gx) * (ay - gy) - (ax - gx) * (cy - gy)) * inv
                s = 1 - u - v
                e = -0.02
                ok &= (u >= e) & (v >= e) & (s >= e)
                t, gx, gy, u, v, s = t[ok], gx[ok], gy[ok], u[ok][:, None], v[ok][:, None], s[ok][:, None]
                self.pos[gy, gx] = p[t, 0] * u + p[t, 1] * v + p[t, 2] * s
                self.nor[gy, gx] = m[t, 0] * u + m[t, 1] * v + m[t, 2] * s
                self.hit[gy, gx] = True
            cw, ch = (c['h'], c['w']) if c['swap'] else (c['w'], c['h'])
            box = (slice(c['y'], c['y'] + ch), slice(c['x'], c['x'] + cw))
            c['box'] = box
            self.sid[box], self.view[box] = c['surf'], c['view']
            iy, ix = ndimage.distance_transform_edt(~self.hit[box], return_distances=False, return_indices=True)
            self.pos[box], self.nor[box] = self.pos[box][iy, ix], self.nor[box][iy, ix]
        self.use = self.sid >= 0
        self.P = self.pos[self.use].astype(np.float32)
        N = self.nor[self.use]
        self.N = N / np.maximum(1e-6, np.linalg.norm(N, axis=1, keepdims=True))
        self.S, self.V = self.sid[self.use], self.view[self.use]
        self.X, self.Y, self.Z = self.P.T
        m = len(self.P)
        self.col, self.rough, self.metal = np.zeros((m, 3), np.float32), np.full(m, 0.5, np.float32), np.zeros(m, np.float32)

    def segments(self, c, kinds):
        """Line pieces of a chart in pixels as (n, 4)."""
        out = []
        name = self.names[c['surf']]
        for l in self.lines:
            if l['surf'] != name or l['kind'] not in kinds:
                continue
            a = np.array(l['pts'], np.float32)
            for flip in ([1, -1] if c['both'] and not (l['one'] and self.kinds[c['surf']] == 'body') else [1]):
                p, m = a[:, :3] * [flip, 1, 1], a[:, 3:] * [flip, 1, 1]
                face = np.abs(m[:, 0]) if c['view'] == SIDE else m[:, 1] * (1 if c['view'] == TOP else -1)
                x, y = self.to_px(c, p[:, 2], p[:, 1] if c['view'] == SIDE else p[:, 0])
                ok = (face[1:] > 0.12) & (face[:-1] > 0.12)
                s = np.stack([x[:-1], y[:-1], x[1:], y[1:]], 1)[ok]
                for q in s:
                    n = int(np.ceil(np.hypot(q[2] - q[0], q[3] - q[1]) / 48)) or 1
                    t = np.linspace(0, 1, n + 1)
                    X, Y = q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t
                    out.append(np.stack([X[:-1], Y[:-1], X[1:], Y[1:]], 1))
        return np.concatenate(out) if out else np.zeros((0, 4), np.float32)

    def distance(self, kinds, reach):
        d = np.full((self.size, self.size), reach, np.float32)
        for c in self.charts:
            by, bx = c['box']
            for ax, ay, bx_, by_ in self.segments(c, kinds):
                x0, x1 = max(bx.start, int(min(ax, bx_) - reach)), min(bx.stop, int(max(ax, bx_) + reach) + 2)
                y0, y1 = max(by.start, int(min(ay, by_) - reach)), min(by.stop, int(max(ay, by_) + reach) + 2)
                if x1 <= x0 or y1 <= y0:
                    continue
                gx, gy = np.arange(x0, x1, dtype=np.float32)[None], np.arange(y0, y1, dtype=np.float32)[:, None]
                dx, dy = bx_ - ax, by_ - ay
                t = np.clip(((gx - ax) * dx + (gy - ay) * dy) / max(1e-6, dx * dx + dy * dy), 0, 1)
                w = d[y0:y1, x0:x1]
                np.minimum(w, np.hypot(gx - ax - t * dx, gy - ay - t * dy), out=w)
        return d

    REACH = 7.0

    def seams(self):
        self.dist = self.distance(('seam', 'bare', 'hatch', 'gap'), self.REACH)
        wide = self.distance(('gap',), self.REACH)
        self.dist = np.minimum(self.dist, np.maximum(0, wide - 0.35))
        self.D = self.dist[self.use] * self.px
        lab, n = ndimage.label((self.dist > 0.8) & self.hit)
        near = ndimage.distance_transform_edt(lab == 0, return_distances=False, return_indices=True)
        self.lab = lab[near[0], near[1]]
        self.n = n + 1
        self.L = self.lab[self.use]

    def rivets(self, pitch=0.045, inset=0.021):
        """Dot coverage of the rivet rows, 0 to 1."""
        dots = np.zeros((self.size, self.size), np.float32)
        for c in self.charts:
            for kinds, off in ((('seam', 'hatch'), (inset, -inset)), (('rivets',), (0,))):
                s = self.segments(c, kinds)
                if not len(s):
                    continue
                run = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
                keep = run > 1e-3
                s, run = s[keep], run[keep]
                start = np.cumsum(run) - run
                p = max(pitch * self.k, 3.0)
                n = (np.floor((start + run) / p) - np.floor(start / p)).astype(int)
                i = np.repeat(np.arange(len(s)), n)
                j = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
                t = ((np.floor(start[i] / p) + 1 + j) * p - start[i]) / run[i]
                dx, dy = (s[i, 2] - s[i, 0]) / run[i], (s[i, 3] - s[i, 1]) / run[i]
                by, bx = c['box']
                for o in off:
                    x, y = s[i, 0] + (s[i, 2] - s[i, 0]) * t - dy * o * self.k, s[i, 1] + (s[i, 3] - s[i, 1]) * t + dx * o * self.k
                    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
                    ok = (ix >= bx.start) & (ix + 1 < bx.stop) & (iy >= by.start) & (iy + 1 < by.stop)
                    fx, fy, ix, iy = (x - ix)[ok], (y - iy)[ok], ix[ok], iy[ok]
                    for a, b, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                        np.maximum.at(dots, (iy + b, ix + a), w)
        return dots[self.use]

    def occlusion(self, dirs=56, cell=0.05):
        """Share of the sky each texel sees, from depth pictures of the aircraft out of many directions."""
        g = np.zeros((self.size, self.size), bool)
        g[::3, ::3] = True
        pick = g & self.use
        p, n = self.pos[pick], self.nor[pick]
        n = n / np.maximum(1e-6, np.linalg.norm(n, axis=1, keepdims=True))
        solid = [self.tp.reshape(-1, 3, 3), self.solid]
        rng, cloud = np.random.default_rng(3), []
        for t in solid:
            a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
            m = np.minimum(4000, np.ceil(a / cell ** 2 * 5)).astype(int)
            i = np.repeat(np.arange(len(t)), m)
            u, v = rng.random((2, len(i)))
            f = u + v > 1
            u[f], v[f] = 1 - u[f], 1 - v[f]
            cloud.append(t[i, 0] + (t[i, 1] - t[i, 0]) * u[:, None] + (t[i, 2] - t[i, 0]) * v[:, None])
        cloud = np.concatenate(cloud).astype(np.float32)
        see, all_ = np.zeros(len(p), np.float32), np.full(len(p), 1e-6, np.float32)
        for i in range(dirs):
            y = 1 - 2 * (i + .5) / dirs
            a = i * 2.399963
            r = np.sqrt(1 - y * y)
            d = np.array([np.cos(a) * r, y, np.sin(a) * r], np.float32)
            e1 = np.cross(d, [0, 1, 0] if abs(y) < .9 else [1, 0, 0])
            e1 /= np.linalg.norm(e1)
            e2 = np.cross(d, e1)
            u, v, z = cloud @ e1 / cell, cloud @ e2 / cell, cloud @ d
            u0, v0 = u.min() - 1, v.min() - 1
            w = int(u.max() - u0) + 3
            h = int(v.max() - v0) + 3
            buf = np.full(w * h, -1e9, np.float32)
            np.maximum.at(buf, (v - v0).astype(np.int64) * w + (u - u0).astype(np.int64), z.astype(np.float32))
            cosine = n @ d
            on = cosine > 0.05
            q = p[on] + n[on] * cell * 1.2
            at = np.clip((q @ e2 / cell - v0).astype(np.int64), 0, h - 1) * w + np.clip((q @ e1 / cell - u0).astype(np.int64), 0, w - 1)
            free = buf[at] < q @ d + cell * 1.5
            see[on] += cosine[on] * free
            all_[on] += cosine[on]
        out = np.ones((self.size, self.size), np.float32)
        ao = see / all_
        coarse = np.zeros((len(range(0, self.size, 3)),) * 2, np.float32)
        mask = np.zeros_like(coarse)
        iy, ix = np.nonzero(pick)
        coarse[iy // 3, ix // 3], mask[iy // 3, ix // 3] = ao, 1
        for c in self.charts:
            by, bx = c['box']
            b = (slice(by.start // 3, by.stop // 3 + 1), slice(bx.start // 3, bx.stop // 3 + 1))
            own = mask[b] * (self.sid[::3, ::3][b] == c['surf']) * (self.view[::3, ::3][b] == c['view'])
            soft = ndimage.gaussian_filter(coarse[b] * own, 1.4) / np.maximum(1e-4, ndimage.gaussian_filter(own, 1.4))
            yy, xx = np.mgrid[by, bx]
            out[by, bx] = ndimage.map_coordinates(soft, [yy / 3 - b[0].start, xx / 3 - b[1].start], order=1, mode='nearest')
        return np.clip(out[self.use], 0, 1)

    def on(self, *names):
        return np.isin(self.S, [self.names.index(n) for n in names])

    def edge(self, v):
        """Coverage of the half space v > 0 in metres, one texel soft."""
        return np.clip(v / self.px + 0.5, 0, 1)

    def polygon(self, u, v, pts):
        pts = np.array(pts, np.float32)
        d, s = np.full(len(u), 1e9, np.float32), np.ones(len(u), np.float32)
        for a, b in zip(pts, np.roll(pts, -1, 0)):
            e, wx, wy = b - a, u - a[0], v - a[1]
            t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1)
            d = np.minimum(d, np.hypot(wx - e[0] * t, wy - e[1] * t))
            c1, c2, c3 = v >= a[1], v < b[1], e[0] * wy > e[1] * wx
            s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        return self.edge(-s * d)

    def lay(self, cover, color, rough=None, metal=None):
        k = np.asarray(cover, np.float32)
        new = np.asarray(rgb(color) if isinstance(color, int) else color, np.float32)
        self.col += (new - self.col) * k[:, None]
        if rough is not None:
            self.rough += (rough - self.rough) * k
        if metal is not None:
            self.metal += (metal - self.metal) * k

    def per_panel(self, seed=1):
        return np.random.default_rng(seed).random(self.n).astype(np.float32)[self.L]

    def grid(self, flat, fill=0.0):
        g = np.full((self.size, self.size), fill, np.float32)
        g[self.use] = flat
        return g
