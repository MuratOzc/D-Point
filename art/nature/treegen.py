import numpy as np


def norm(a, axis=-1):
    return a / np.maximum(np.linalg.norm(a, axis=axis, keepdims=True), 1e-12)


UP = np.array([0.0, 0.0, 1.0])


def frame_quat(z, up):
    """Quaternions whose +Z is z and whose +Y is as close to up as possible."""
    z = norm(np.asarray(z, float))
    up = np.broadcast_to(np.asarray(up, float), z.shape)
    x = np.cross(up, z)
    bad = np.linalg.norm(x, axis=1) < 1e-4
    x[bad] = np.cross(np.array([0.37, 0.61, 0.7]), z[bad])
    x = norm(x)
    y = np.cross(z, x)
    m = np.stack([x, y, z], 2)
    w = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2])) / 2
    a = np.sqrt(np.maximum(0, 1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2])) / 2
    b = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2])) / 2
    c = np.sqrt(np.maximum(0, 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2])) / 2
    a = np.copysign(a, m[:, 2, 1] - m[:, 1, 2])
    b = np.copysign(b, m[:, 0, 2] - m[:, 2, 0])
    c = np.copysign(c, m[:, 1, 0] - m[:, 0, 1])
    return norm(np.stack([w, a, b, c], 1))


class Noise3:
    def __init__(self, rng, n=24):
        self.k = rng.normal(size=(n, 3))
        self.p = rng.uniform(0, 6.283, (n, 3))

    def __call__(self, p, f=1.0):
        a = (np.asarray(p) * f) @ self.k.T
        return np.stack([np.sin(a + self.p[:, i]).sum(1) for i in range(3)], 1) / np.sqrt(len(self.k) / 2) * 0.6


class Skeleton:
    def __init__(self, pos, parent):
        self.pos, self.parent = np.array(pos, float), np.array(parent, int)

    @staticmethod
    def colonize(rng, attract, pos0, parent0, step, infl, kill, tropism=(0, 0, 0), inertia=0.35, jitter=0.12, iters=400, cap=14000, grow_from=0):
        P = np.zeros((cap, 3))
        par = np.full(cap, -1)
        kids = np.zeros(cap, int)
        n = len(pos0)
        P[:n], par[:n] = pos0, parent0
        for i in range(1, n):
            kids[par[i]] += 1
        D = np.zeros((cap, 3))
        D[1:n] = norm(P[1:n] - P[np.maximum(par[1:n], 0)])
        D[0] = UP
        A = np.array(attract, float)
        near = np.zeros(len(A), int)
        dist = np.full(len(A), 1e9)

        def update(lo, hi):
            for s in range(lo, hi, 256):
                e = min(hi, s + 256)
                d = ((A[:, None] - P[None, s:e]) ** 2).sum(2)
                k = d.argmin(1)
                q = d[np.arange(len(A)), k]
                m = q < dist
                dist[m], near[m] = q[m], k[m] + s
        update(grow_from, n)
        trop = np.asarray(tropism, float)
        for _ in range(iters):
            act = dist < infl * infl
            if not act.any() or n > cap - 600:
                break
            v = norm(A[act] - P[near[act]])
            acc = np.zeros((n, 3))
            np.add.at(acc, near[act], v)
            g = np.unique(near[act])
            g = g[kids[g] < 4]
            if not len(g):
                break
            d = norm(norm(acc[g]) + trop + inertia * D[g] + rng.normal(0, jitter, (len(g), 3)))
            q = P[g] + d * step
            clash = np.array([np.linalg.norm(P[:n][par[:n] == a] - b, axis=1).min() < 0.45 * step if kids[a] else False for a, b in zip(g, q)])
            if clash.any():
                stuck = np.isin(near, g[clash]) & act
                dist[stuck] = 1e9
                kill_now = stuck & (rng.random(len(A)) < 0.7)
                keep = ~kill_now
                A, near, dist = A[keep], near[keep], dist[keep]
            g, q, d = g[~clash], q[~clash], d[~clash]
            if len(g):
                m = len(g)
                P[n:n + m], par[n:n + m], D[n:n + m] = q, g, d
                np.add.at(kids, g, 1)
                update(n, n + m)
                n += m
            keep = dist > kill * kill
            A, near, dist = A[keep], near[keep], dist[keep]
            if not len(A):
                break
        return Skeleton(P[:n], par[:n])

    def radii(self, r_base, r_tip, power, floor=None):
        n = len(self.pos)
        a = np.zeros(n)
        cnt = np.zeros(n, int)
        for i in range(n - 1, 0, -1):
            if cnt[i] == 0:
                a[i] = 1.0
            a[self.parent[i]] += a[i]
            cnt[self.parent[i]] += 1
        a[0] = max(a[0], 1)
        r = a ** (1 / power)
        lo, hi = 1.0, r[0]
        self.weight = a
        self.r = r_tip + (r - lo) / max(hi - lo, 1e-6) * (r_base - r_tip)
        self.kids = cnt
        return self

    def chains(self):
        """Splits the graph into tapering runs; each entry is (node list incl. parent junction, parent chain, order)."""
        n = len(self.pos)
        best = np.full(n, -1)
        d = np.zeros((n, 3))
        d[1:] = norm(self.pos[1:] - self.pos[self.parent[1:]])
        score = np.full(n, -1.0)
        for i in range(1, n):
            p = self.parent[i]
            s = self.r[i] * (1 + 0.35 * max(0.0, float(d[i] @ d[p])))
            if s > score[p]:
                score[p], best[p] = s, i
        self.dir = d
        out, owner = [], np.full(n, -1)
        starts = [(0, -1, 0)]
        kids = [[] for _ in range(n)]
        for i in range(1, n):
            kids[self.parent[i]].append(i)
        while starts:
            i, pc, order = starts.pop()
            run = [i] if pc < 0 else [self.parent[i], i]
            c = len(out)
            owner[i] = c
            while best[run[-1]] >= 0:
                run.append(best[run[-1]])
                owner[run[-1]] = c
            out.append((np.array(run), pc, order))
            for q in run[1:] if pc >= 0 else run:
                for k in kids[q]:
                    if owner[k] < 0 and k not in run:
                        starts.append((k, c, order + 1))
        self.owner = owner
        return out

    def smooth(self, it=2, k=0.5, fixed=1):
        n = len(self.pos)
        for _ in range(it):
            acc, w = np.zeros((n, 3)), np.zeros(n)
            np.add.at(acc, self.parent[1:], self.pos[1:] * self.r[1:, None])
            np.add.at(w, self.parent[1:], self.r[1:])
            m = np.arange(n) >= fixed
            m &= w > 0
            t = np.zeros((n, 3))
            t[m] = (acc[m] / w[m, None] + self.pos[self.parent[m]]) / 2
            self.pos[m] = self.pos[m] * (1 - k) + t[m] * k


def spline(P, R, spacing):
    """Catmull-Rom through P with radii R, resampled so ring spacing follows radius."""
    n = len(P)
    if n == 2:
        P = np.stack([P[0], (P[0] + P[1]) / 2, P[1]])
        R = np.array([R[0], (R[0] + R[1]) / 2, R[1]])
        n = 3
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    pts, rad = [], []
    for i in range(n - 1):
        m = max(1, int(np.ceil(seg[i] / spacing((R[i] + R[i + 1]) / 2))))
        t = (np.arange(m) / m)[:, None]
        a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]
        pts.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
        rad.append(R[i] + (R[i + 1] - R[i]) * t[:, 0])
    pts.append(P[-1:])
    rad.append(R[-1:])
    return np.concatenate(pts), np.concatenate(rad)


def frames(P):
    T = np.gradient(P, axis=0)
    T = norm(T)
    x = np.cross(T[0], [0.0, 1.0, 0.0] if abs(T[0][1]) < 0.9 else [1.0, 0.0, 0.0])
    x /= np.linalg.norm(x)
    X = np.empty_like(P)
    for i, t in enumerate(T):
        x = x - t * (x @ t)
        x /= max(np.linalg.norm(x), 1e-9)
        X[i] = x
    return T, X, np.cross(T, X)
