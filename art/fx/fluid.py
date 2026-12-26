"""Fluid on a staggered grid, simulated on the GPU, and its six-way lit picture. Index space: cell centres at whole numbers, y up, the viewer at +z."""
import os
import numpy as np
import warp as wp

wp.config.quiet = True
wp.config.enable_backward = False
if 'WARP_CACHE_PATH' in os.environ: wp.config.kernel_cache_dir = os.environ['WARP_CACHE_PATH']
wp.init()
DEV = 'cuda:0'
F3 = wp.array(dtype=wp.float32, ndim=3)

@wp.func
def at(f: F3, i: int, j: int, k: int) -> float:
    s = f.shape
    return f[wp.clamp(i, 0, s[0] - 1), wp.clamp(j, 0, s[1] - 1), wp.clamp(k, 0, s[2] - 1)]

@wp.func
def tri(f: F3, p: wp.vec3) -> float:
    x = wp.floor(p[0]); y = wp.floor(p[1]); z = wp.floor(p[2])
    a = p[0] - x; b = p[1] - y; c = p[2] - z
    i = int(x); j = int(y); k = int(z)
    return ((at(f, i, j, k) * (1.0 - a) + at(f, i + 1, j, k) * a) * (1.0 - b) + (at(f, i, j + 1, k) * (1.0 - a) + at(f, i + 1, j + 1, k) * a) * b) * (1.0 - c) + \
           ((at(f, i, j, k + 1) * (1.0 - a) + at(f, i + 1, j, k + 1) * a) * (1.0 - b) + (at(f, i, j + 1, k + 1) * (1.0 - a) + at(f, i + 1, j + 1, k + 1) * a) * b) * c

@wp.func
def flow(u: F3, v: F3, w: F3, p: wp.vec3) -> wp.vec3:
    return wp.vec3(tri(u, p + wp.vec3(0.5, 0.0, 0.0)), tri(v, p + wp.vec3(0.0, 0.5, 0.0)), tri(w, p + wp.vec3(0.0, 0.0, 0.5)))

@wp.func
def back(u: F3, v: F3, w: F3, p: wp.vec3, dt: float) -> wp.vec3:
    return p - flow(u, v, w, p - flow(u, v, w, p) * (0.5 * dt)) * dt

@wp.kernel
def advect(f: F3, u: F3, v: F3, w: F3, off: wp.vec3, dt: float, out: F3):
    i, j, k = wp.tid()
    p = wp.vec3(float(i), float(j), float(k)) - off
    out[i, j, k] = tri(f, back(u, v, w, p, dt) + off)

@wp.kernel
def correct(f: F3, hat: F3, u: F3, v: F3, w: F3, off: wp.vec3, dt: float, keep: float, out: F3):
    i, j, k = wp.tid()
    p = wp.vec3(float(i), float(j), float(k)) - off
    q = back(u, v, w, p, dt) + off
    r = hat[i, j, k] + 0.5 * keep * (f[i, j, k] - tri(hat, back(u, v, w, p, -dt) + off))
    a = int(wp.floor(q[0])); b = int(wp.floor(q[1])); c = int(wp.floor(q[2]))
    lo = 1.0e9; hi = -1.0e9
    for n in range(8):
        s = at(f, a + (n & 1), b + ((n >> 1) & 1), c + (n >> 2))
        lo = wp.min(lo, s); hi = wp.max(hi, s)
    out[i, j, k] = wp.clamp(r, lo, hi)

@wp.kernel
def curl(u: F3, v: F3, w: F3, ox: F3, oy: F3, oz: F3, mag: F3):
    i, j, k = wp.tid()
    p = wp.vec3(float(i), float(j), float(k))
    ex = wp.vec3(1.0, 0.0, 0.0); ey = wp.vec3(0.0, 1.0, 0.0); ez = wp.vec3(0.0, 0.0, 1.0)
    dx = (flow(u, v, w, p + ex) - flow(u, v, w, p - ex)) * 0.5
    dy = (flow(u, v, w, p + ey) - flow(u, v, w, p - ey)) * 0.5
    dz = (flow(u, v, w, p + ez) - flow(u, v, w, p - ez)) * 0.5
    o = wp.vec3(dy[2] - dz[1], dz[0] - dx[2], dx[1] - dy[0])
    ox[i, j, k] = o[0]; oy[i, j, k] = o[1]; oz[i, j, k] = o[2]; mag[i, j, k] = wp.length(o)

@wp.kernel
def push(ox: F3, oy: F3, oz: F3, mag: F3, smoke: F3, heat: F3, conf: float, lift: float, weight: float, stir: float, scale: float, t: float, drag: float, seed: int, dt: float, u: F3, v: F3, w: F3):
    i, j, k = wp.tid()
    g = wp.vec3(at(mag, i + 1, j, k) - at(mag, i - 1, j, k), at(mag, i, j + 1, k) - at(mag, i, j - 1, k), at(mag, i, j, k + 1) - at(mag, i, j, k - 1))
    f = wp.cross(g / (wp.length(g) + 1.0e-4), wp.vec3(ox[i, j, k], oy[i, j, k], oz[i, j, k])) * conf
    d = smoke[i, j, k]; h = heat[i, j, k]
    f = f + wp.vec3(0.0, lift * h - weight * d, 0.0)
    if stir > 0.0 and d + h > 0.01:
        s = wp.rand_init(seed)
        q = wp.vec4(float(i) * scale, float(j) * scale, float(k) * scale, t)
        f = f + (wp.curlnoise(s, q) + wp.curlnoise(s, q * 2.3) * 0.6) * (stir * wp.min(1.0, d + h))
    e = 1.0 / (1.0 + drag * dt)
    u[i, j, k] = (u[i, j, k] + f[0] * dt) * e
    v[i, j, k] = (v[i, j, k] + f[1] * dt) * e
    w[i, j, k] = (w[i, j, k] + f[2] * dt) * e

@wp.kernel
def burn(fuel: F3, heat: F3, smoke: F3, rate: float, warm: float, soot: float, swell: float, cool4: float, cool1: float, thin: float, dt: float, src: F3):
    i, j, k = wp.tid()
    q = wp.min(fuel[i, j, k], rate * dt)
    fuel[i, j, k] = fuel[i, j, k] - q
    h = heat[i, j, k] + warm * q
    h2 = h * h
    heat[i, j, k] = wp.max(0.0, h - dt * (cool4 * h2 * h2 + cool1 * h))
    smoke[i, j, k] = (smoke[i, j, k] + soot * q) * wp.exp(-thin * dt)
    src[i, j, k] = swell * q / dt

@wp.kernel
def diverge(u: F3, v: F3, w: F3, src: F3, ground: int, div: F3):
    i, j, k = wp.tid()
    if ground == 1 and j == 0: v[i, j, k] = 0.0
    div[i, j, k] = at(u, i + 1, j, k) - u[i, j, k] + at(v, i, j + 1, k) - wp.where(ground == 1 and j == 0, 0.0, v[i, j, k]) + at(w, i, j, k + 1) - w[i, j, k] - src[i, j, k]

@wp.func
def pat(p: F3, i: int, j: int, k: int, ground: int) -> float:
    s = p.shape
    if j < 0 and ground == 1: return p[i, 0, k]
    if i < 0 or j < 0 or k < 0 or i >= s[0] or j >= s[1] or k >= s[2]: return 0.0
    return p[i, j, k]

@wp.func
def open_rim(s: wp.vec3i, i: int, j: int, k: int, ground: int) -> bool:
    return i == 0 or k == 0 or i >= s[0] - 1 or j >= s[1] - 1 or k >= s[2] - 1 or (j == 0 and ground == 0)

@wp.func
def size(p: F3) -> wp.vec3i:
    return wp.vec3i(p.shape[0], p.shape[1], p.shape[2])

@wp.kernel
def relax(p: F3, b: F3, odd: int, om: float, ground: int):
    i, j, k2 = wp.tid()
    k = k2 * 2 + ((i + j + odd) & 1)
    if open_rim(size(p), i, j, k, ground): return
    s = pat(p, i + 1, j, k, ground) + pat(p, i - 1, j, k, ground) + pat(p, i, j + 1, k, ground) + pat(p, i, j - 1, k, ground) + pat(p, i, j, k + 1, ground) + pat(p, i, j, k - 1, ground)
    p[i, j, k] = p[i, j, k] + om * ((s - b[i, j, k]) / 6.0 - p[i, j, k])

@wp.kernel
def residual(p: F3, b: F3, ground: int, out: F3):
    """Eightfold average of the residual, scaled to the coarser cell."""
    i, j, k = wp.tid()
    r = 0.0
    for n in range(8):
        a = i * 2 + (n & 1); c = j * 2 + ((n >> 1) & 1); d = k * 2 + (n >> 2)
        if open_rim(size(p), a, c, d, ground): continue
        s = pat(p, a + 1, c, d, ground) + pat(p, a - 1, c, d, ground) + pat(p, a, c + 1, d, ground) + pat(p, a, c - 1, d, ground) + pat(p, a, c, d + 1, ground) + pat(p, a, c, d - 1, ground)
        r = r + b[a, c, d] - (s - 6.0 * p[a, c, d])
    out[i, j, k] = r * 0.5

@wp.kernel
def prolong(c: F3, ground: int, p: F3):
    i, j, k = wp.tid()
    if open_rim(size(p), i, j, k, ground): return
    p[i, j, k] = p[i, j, k] + tri(c, wp.vec3(float(i) * 0.5 - 0.25, float(j) * 0.5 - 0.25, float(k) * 0.5 - 0.25))

@wp.kernel
def subtract(p: F3, ground: int, rim: float, u: F3, v: F3, w: F3):
    i, j, k = wp.tid()
    s = p.shape; c = p[i, j, k]
    e = wp.min(wp.min(wp.min(i, s[0] - 1 - i), wp.min(k, s[2] - 1 - k)), wp.where(ground == 1, s[1] - 1 - j, wp.min(j, s[1] - 1 - j)))
    q = wp.min(1.0, 0.8 + 0.2 * float(e) / rim)
    u[i, j, k] = (u[i, j, k] - (c - pat(p, i - 1, j, k, ground))) * q
    w[i, j, k] = (w[i, j, k] - (c - pat(p, i, j, k - 1, ground))) * q
    if ground == 1 and j == 0: v[i, j, k] = 0.0
    else: v[i, j, k] = (v[i, j, k] - (c - pat(p, i, j - 1, k, ground))) * q

@wp.kernel
def peak(u: F3, v: F3, w: F3, top: wp.array(dtype=wp.float32)):
    i, j, k = wp.tid()
    wp.atomic_max(top, 0, wp.max(wp.abs(u[i, j, k]), wp.max(wp.abs(v[i, j, k]), wp.abs(w[i, j, k]))))

@wp.kernel
def spout(cx: float, cz: float, r: float, top: float, speed: float, fuel: float, heat: float, smoke: float, rough: float, scale: float, t: float, seed: int, fu: F3, he: F3, sm: F3, u: F3, v: F3, w: F3):
    i, j, k = wp.tid()
    d = wp.sqrt((float(i) - cx) * (float(i) - cx) + (float(k) - cz) * (float(k) - cz))
    if float(j) > top or d > r * 1.6: return
    n = wp.noise(wp.rand_init(seed), wp.vec4(float(i) * scale, float(j) * scale, float(k) * scale, t)) * rough
    m = wp.clamp((r * (1.0 + n) - d) / (r * 0.3), 0.0, 1.0)
    if m <= 0.0: return
    fu[i, j, k] = wp.max(fu[i, j, k], fuel * m * (1.0 + n)); he[i, j, k] = wp.max(he[i, j, k], heat * m); sm[i, j, k] = wp.max(sm[i, j, k], smoke * m)
    v[i, j, k] = v[i, j, k] + (speed * (1.0 + n) - v[i, j, k]) * m

@wp.struct
class Grain:
    p: wp.vec3
    v: wp.vec3
    drag: float
    mass: float

@wp.kernel
def fly(g: wp.array(dtype=Grain), light: float, fall: float, stir: float, scale: float, t: float, seed: int, dt: float):
    i = wp.tid(); a = g[i]
    s = wp.rand_init(seed); q = a.p * scale
    air = (wp.curlnoise(s, wp.vec4(q[0], q[1], q[2], t)) + wp.curlnoise(s, wp.vec4(q[0] * 2.7, q[1] * 2.7, q[2] * 2.7, t * 1.6)) * 0.5) * stir
    e = 1.0 / (1.0 + a.drag * dt)
    a.v = (a.v + (air * a.drag - wp.vec3(0.0, wp.where(a.drag > 1.3, fall * light, fall), 0.0)) * dt) * e
    a.p = a.p + a.v * dt
    if a.p[1] < 0.0:
        a.p[1] = 0.0; a.v = wp.vec3(a.v[0] * 0.3, 0.0, a.v[2] * 0.3)
        if t > 0.1: a.mass = a.mass * wp.exp(-9.0 * dt)
    g[i] = a

@wp.kernel
def splat(g: wp.array(dtype=Grain), unit: float, cx: float, cz: float, s: F3, u: F3, v: F3, w: F3):
    a = g[wp.tid()]; n = s.shape
    x = a.p[0] * unit + cx - 0.5; y = wp.max(a.p[1] * unit - 0.5, 0.0); z = a.p[2] * unit + cz - 0.5
    i = int(wp.floor(x)); j = int(wp.floor(y)); k = int(wp.floor(z))
    if i < 0 or k < 0 or i >= n[0] - 1 or j >= n[1] - 1 or k >= n[2] - 1: return
    f = wp.vec3(x - float(i), y - float(j), z - float(k))
    for q in range(8):
        b = wp.vec3i(q & 1, (q >> 1) & 1, q >> 2)
        m = a.mass * wp.where(b[0] == 1, f[0], 1.0 - f[0]) * wp.where(b[1] == 1, f[1], 1.0 - f[1]) * wp.where(b[2] == 1, f[2], 1.0 - f[2])
        wp.atomic_add(s, i + b[0], j + b[1], k + b[2], m)
        wp.atomic_add(u, i + b[0], j + b[1], k + b[2], m * a.v[0] * unit); wp.atomic_add(v, i + b[0], j + b[1], k + b[2], m * a.v[1] * unit); wp.atomic_add(w, i + b[0], j + b[1], k + b[2], m * a.v[2] * unit)

@wp.kernel
def average(s: F3, u: F3, v: F3, w: F3):
    i, j, k = wp.tid(); e = 1.0 / wp.max(s[i, j, k], 1.0e-6)
    u[i, j, k] = u[i, j, k] * e; v[i, j, k] = v[i, j, k] * e; w[i, j, k] = w[i, j, k] * e

class Fluid:
    """Velocities are cells per second divided by the cells of a unit; the box is 2 units wide, x and z from -1 to 1."""
    def __init__(self, nx, ny, nz, ground=False, **k):
        self.n = (nx, ny, nz); self.unit = nx / 2; self.ground = int(ground); self.t = 0.0
        self.k = dict(conf=0.25, lift=0.0, weight=0.0, stir=0.0, scale=4.0, drag=0.0, rate=0.0, warm=0.0, soot=0.0, swell=0.0, cool4=0.0, cool1=0.0, thin=0.0, sharp=1.0, seed=1) | k
        z = lambda s=self.n: wp.zeros(s, dtype=wp.float32, device=DEV)
        self.u, self.v, self.w, self.smoke, self.heat, self.fuel = (z() for _ in range(6))
        self.a, self.b, self.c, self.d, self.div, self.src = (z() for _ in range(6))
        self.levels = [(z(), None)]
        s = self.n
        while min(s) >= 16 and all(q % 2 == 0 for q in s):
            s = tuple(q // 2 for q in s); self.levels.append((z(s), z(s)))
    def grid(self):
        nx, ny, nz = self.n; h = 1 / self.unit
        x = (np.arange(nx) + 0.5) * h - 1; y = (np.arange(ny) + 0.5) * h - (0 if self.ground else ny * h / 2); w = (np.arange(nz) + 0.5) * h - nz * h / 2
        return np.meshgrid(x.astype('f4'), y.astype('f4'), w.astype('f4'), indexing='ij')
    def put(self, **f):
        for name, a in f.items():
            if name in 'uvw': a = a * self.unit
            wp.copy(getattr(self, name), wp.array(np.ascontiguousarray(a, dtype='f4'), dtype=wp.float32, device=DEV))
    def _move(self, name, off, dt, keep):
        f = getattr(self, name)
        wp.launch(advect, self.n, [f, self.u, self.v, self.w, off, dt], [self.a], device=DEV)
        out = wp.zeros(self.n, dtype=wp.float32, device=DEV)
        wp.launch(correct, self.n, [f, self.a, self.u, self.v, self.w, off, dt, keep], [out], device=DEV)
        return out
    def _smooth(self, p, b, times, om=1.25):
        dim = (p.shape[0], p.shape[1], (p.shape[2] + 1) // 2)
        for _ in range(times):
            for odd in (0, 1): wp.launch(relax, dim, [p, b, odd, om, self.ground], device=DEV)
    def _cycle(self, l, b):
        p = self.levels[l][0]
        if l == len(self.levels) - 1: self._smooth(p, b, 24, 1.6); return
        self._smooth(p, b, 2)
        cp, cb = self.levels[l + 1]
        wp.launch(residual, cp.shape, [p, b, self.ground], [cb], device=DEV)
        cp.zero_(); self._cycle(l + 1, cb)
        wp.launch(prolong, p.shape, [cp, self.ground], [p], device=DEV)
        self._smooth(p, b, 2)
    def step(self, dt):
        k = self.k; o = [wp.vec3(0.5, 0, 0), wp.vec3(0, 0.5, 0), wp.vec3(0, 0, 0.5)]; z = wp.vec3(0, 0, 0)
        new = {n: self._move(n, q, dt, k['sharp']) for n, q in (('u', o[0]), ('v', o[1]), ('w', o[2]), ('smoke', z), ('heat', z), ('fuel', z))}
        for n, f in new.items(): setattr(self, n, f)
        wp.launch(burn, self.n, [self.fuel, self.heat, self.smoke, k['rate'], k['warm'], k['soot'], k['swell'], k['cool4'], k['cool1'], k['thin'], dt], [self.src], device=DEV)
        wp.launch(curl, self.n, [self.u, self.v, self.w], [self.a, self.b, self.c, self.d], device=DEV)
        U = self.unit
        wp.launch(push, self.n, [self.a, self.b, self.c, self.d, self.smoke, self.heat, k['conf'] * U / 64, k['lift'] * U, k['weight'] * U, k['stir'] * U, k['scale'] / U, self.t * 2, k['drag'], k['seed'], dt], [self.u, self.v, self.w], device=DEV)
        wp.launch(diverge, self.n, [self.u, self.v, self.w, self.src, self.ground], [self.div], device=DEV)
        for _ in range(3): self._cycle(0, self.div)
        wp.launch(subtract, self.n, [self.levels[0][0], self.ground, 5.0], [self.u, self.v, self.w], device=DEV)
        self.t += dt
    def fastest(self):
        top = wp.zeros(1, dtype=wp.float32, device=DEV)
        wp.launch(peak, self.n, [self.u, self.v, self.w], [top], device=DEV)
        return float(top.numpy()[0])
    def run(self, until, cfl=2.0, most=0.02, feed=None):
        while self.t < until - 1e-6:
            if feed: feed(self)
            self.step(min(until - self.t, most, cfl / max(self.fastest(), 1e-3)))

@wp.kernel
def depth_x(s: F3, side: int, out: F3):
    j, k = wp.tid(); n = s.shape[0]; t = float(0.0)
    for q in range(n):
        i = wp.where(side == 1, n - 1 - q, q); d = s[i, j, k]
        out[i, j, k] = t + d * 0.5; t = t + d
@wp.kernel
def depth_y(s: F3, side: int, out: F3):
    i, k = wp.tid(); n = s.shape[1]; t = float(0.0)
    for q in range(n):
        j = wp.where(side == 1, n - 1 - q, q); d = s[i, j, k]
        out[i, j, k] = t + d * 0.5; t = t + d
@wp.kernel
def depth_z(s: F3, side: int, out: F3):
    i, j = wp.tid(); n = s.shape[2]; t = float(0.0)
    for q in range(n):
        k = wp.where(side == 1, n - 1 - q, q); d = s[i, j, k]
        out[i, j, k] = t + d * 0.5; t = t + d

@wp.kernel
def mixed(smoke: F3, heat: F3, a: float, b: float, out: F3):
    i, j, k = wp.tid()
    out[i, j, k] = smoke[i, j, k] * a + heat[i, j, k] * b

@wp.func
def glow(t: float) -> float:
    return 0.72 * wp.exp(-t) + 0.28 * wp.exp(-0.25 * t)

P2 = wp.array(dtype=wp.float32, ndim=3)
@wp.kernel
def picture(s: F3, heat: F3, u: F3, v: F3, w: F3, xp: F3, xm: F3, yp: F3, ym: F3, zp: F3, zm: F3, soft: float, cx: float, cy: float, half: float, res: int, out: P2):
    """Channels: light from +x -x +y -y +z -z, heat, alpha, mean speed x, y."""
    r, c = wp.tid(); n = s.shape
    x = cx + ((float(c) + 0.5) / float(res) * 2.0 - 1.0) * half - 0.5
    y = cy + (1.0 - (float(r) + 0.5) / float(res) * 2.0) * half - 0.5
    T = float(1.0); A = float(0.0); H = float(0.0); vx = float(0.0); vy = float(0.0)
    a0 = float(0.0); a1 = float(0.0); a2 = float(0.0); a3 = float(0.0); a4 = float(0.0); a5 = float(0.0)
    if x > 0.0 and y > -0.5 and x < float(n[0] - 1) and y < float(n[1] - 1):
        for q in range(n[2]):
            p = wp.vec3(x, wp.max(y, 0.0), float(n[2] - 1 - q))
            d = tri(s, p)
            if d < 1.0e-5: continue
            g = T * (1.0 - wp.exp(-d))
            a0 = a0 + g * glow(tri(xp, p) * soft); a1 = a1 + g * glow(tri(xm, p) * soft)
            a2 = a2 + g * glow(tri(yp, p) * soft); a3 = a3 + g * glow(tri(ym, p) * soft)
            a4 = a4 + g * glow(tri(zp, p) * soft); a5 = a5 + g * glow(tri(zm, p) * soft)
            h = tri(heat, p); H = H + g * h * h * wp.sqrt(h)
            f = flow(u, v, w, p); vx = vx + g * f[0]; vy = vy + g * f[1]
            A = A + g; T = T * wp.exp(-d)
            if T < 0.004: break
    e = 1.0 / wp.max(A, 1.0e-3)
    out[r, c, 0] = a0 * e; out[r, c, 1] = a1 * e; out[r, c, 2] = a2 * e; out[r, c, 3] = a3 * e; out[r, c, 4] = a4 * e; out[r, c, 5] = a5 * e
    out[r, c, 6] = wp.pow(wp.max(H * e, 0.0), 0.4); out[r, c, 7] = A; out[r, c, 8] = vx * e; out[r, c, 9] = vy * e

@wp.kernel
def shade_sum(s: F3, out: wp.array(dtype=wp.float32, ndim=2)):
    i, j = wp.tid(); t = float(0.0)
    for k in range(s.shape[2]): t = t + s[i, j, k]
    out[i, j] = t

class Spray:
    """Grains thrown from the ground; coarse ones fly, fine ones stop and hang in the air."""
    def __init__(self, n, p, v, drag, mass, fall, stir, scale, seed):
        self.f = Fluid(n, n, n, ground=True); a = np.zeros(len(p), dtype=Grain.numpy_dtype())
        a['p'], a['v'], a['drag'], a['mass'] = p, v, drag, mass
        self.g = wp.array(a, dtype=Grain, device=DEV); self.k = (fall, stir, scale); self.seed = seed; self.t = 0.0
    def run(self, until, most=0.01):
        while self.t < until - 1e-6:
            dt = min(most, until - self.t)
            wp.launch(fly, len(self.g), [self.g, self.fine, *self.k, self.t * 1.5, self.seed, dt], device=DEV); self.t += dt
        f = self.f; f.t = self.t
        for a in (f.smoke, f.u, f.v, f.w): a.zero_()
        wp.launch(splat, len(self.g), [self.g, f.unit, f.n[0] / 2, f.n[2] / 2], [f.smoke, f.u, f.v, f.w], device=DEV)
        wp.launch(average, f.n, [f.smoke], [f.u, f.v, f.w], device=DEV)

class Lens:
    """Follows the cloud with a window that only grows, so every frame fills its tile."""
    def __init__(self, f, res, a, b=0.0, soft=0.5, bottom=False, half=None, pad=1.06):
        self.f, self.res, self.a, self.b, self.soft, self.bottom, self.fixed, self.pad = f, res, a / f.unit, b / f.unit, soft, bottom, half, pad
        self.cx = f.n[0] / 2; self.cy = 0.0 if f.ground else f.n[1] / 2; self.half = 0.0; self.first = True
        self.s = wp.zeros(f.n, dtype=wp.float32, device=DEV); self.v = [wp.zeros(f.n, dtype=wp.float32, device=DEV) for _ in range(6)]
    def frame(self, res, half):
        n = self.f.n; tau = wp.zeros((n[0], n[1]), dtype=wp.float32, device=DEV)
        wp.launch(shade_sum, (n[0], n[1]), [self.s], [tau], device=DEV)
        al = 1 - np.exp(-tau.numpy()); m = al > 0.06; m2 = al * m
        if m2.sum() > 0:
            x, y = np.meshgrid(np.arange(n[0]) + 0.5, np.arange(n[1]) + 0.5, indexing='ij')
            cx = (m2 * x).sum() / m2.sum(); cy = (m2 * y).sum() / m2.sum(); q = 1.0 if self.first else 0.5
            self.cx += (cx - self.cx) * q; self.cy += (cy - self.cy) * q; self.first = False
            r = np.sort(np.hypot(x - self.cx, y - self.cy)[m]); self.half = max(self.half, r[int(len(r) * 0.997)] * self.pad)
    def shoot(self):
        f, s = self.f, self.s; n = f.n
        wp.launch(mixed, n, [f.smoke, f.heat, self.a, self.b], [s], device=DEV)
        if self.fixed is None: self.frame(self.res, None)
        else:
            self.half = self.fixed * f.unit
            if self.bottom: self.cy = self.half
        for q, (k, d) in enumerate(((depth_x, (n[1], n[2])), (depth_y, (n[0], n[2])), (depth_z, (n[0], n[1])))):
            for side in (1, 0): wp.launch(k, d, [s, side], [self.v[q * 2 + 1 - side]], device=DEV)
        out = wp.zeros((self.res, self.res, 10), dtype=wp.float32, device=DEV)
        wp.launch(picture, (self.res, self.res), [s, f.heat, f.u, f.v, f.w, *self.v, self.soft, float(self.cx), float(self.cy), float(self.half), self.res], [out], device=DEV)
        return out.numpy(), (self.cx, self.cy, self.half, f.t)

def flows(shots):
    """Displacement of the picture from each frame to the next, in tile widths, y up."""
    out = []
    for i, (p, (cx, cy, h, t)) in enumerate(shots):
        q, (nx, ny, nh, nt) = shots[min(i + 1, len(shots) - 1)]
        r = p.shape[0]; g = (np.arange(r) + 0.5) / r * 2 - 1; X, Y = np.meshgrid(g, -g)
        wx = cx + X * h + p[..., 8] * (nt - t); wy = cy + Y * h + p[..., 9] * (nt - t)
        out.append(np.stack([((wx - nx) / nh - X) * 0.5, ((wy - ny) / nh - Y) * 0.5], -1) * (p[..., 7:8] > 0.02) if nt > t else np.zeros((r, r, 2), 'f4'))
    return out

def fbm(shape, freq, seed, octaves=4, gain=0.55):
    """Periodic noise by filtered white noise, zero mean, unit deviation."""
    rng = np.random.default_rng(seed); w = np.fft.rfftn(rng.standard_normal(shape).astype('f4'))
    k = np.sqrt(sum(np.square(g) for g in np.meshgrid(*[np.fft.fftfreq(n) * n for n in shape[:-1]], np.fft.rfftfreq(shape[-1]) * shape[-1], indexing='ij')))
    amp = sum(gain ** o * np.exp(-np.square(np.log2(np.maximum(k, 1e-3) / (freq * 2 ** o))) * 2.2) / (freq * 2 ** o) ** 1.5 for o in range(octaves))
    f = np.fft.irfftn(w * amp, shape, axes=range(len(shape))).astype('f4')
    return (f - f.mean()) / f.std()

def look(p, sun=(-0.55, 0.65, 0.52), rgb=(0.5, 0.46, 0.4), heat=0.0, back=(0.30, 0.42, 0.62)):
    """The picture as the game shades it, over a sky colour."""
    l = np.array(sun) / np.linalg.norm(sun); w = l * l
    s = w[0] * p[..., 0 if l[0] > 0 else 1] + w[1] * p[..., 2 if l[1] > 0 else 3] + w[2] * p[..., 4 if l[2] > 0 else 5]
    sky = np.array([0.30, 0.38, 0.52]); gr = np.array([0.12, 0.11, 0.09])
    amb = sky * (p[..., 2:3] * 0.5 + (p[..., 0:1] + p[..., 1:2] + p[..., 4:5]) * 0.14) + gr * p[..., 3:4] * 0.42
    c = np.array(rgb) * (s[..., None] * np.array([3.2, 3.0, 2.7]) * 0.6 + amb)
    t = p[..., 6] * heat; st = lambda a, b: np.clip((t - a) / (b - a), 0, 1)[..., None] ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1)[..., None])
    e = np.array([1, .09, .008]); 
    for a, b, q in ((.08, .45, (1, .27, .035)), (.45, .95, (1, .55, .2)), (.95, 1.7, (1, .83, .6))): e = e + (np.array(q) - e) * st(a, b)
    c = c + e * (t * t * (1.7 + 5.2 * t))[..., None]
    c = c * p[..., 7:8] + np.array(back) * (1 - p[..., 7:8])
    return (np.clip(1 - np.exp(-c * 1.1), 0, 1) ** (1 / 2.2) * 255).astype('u1')
