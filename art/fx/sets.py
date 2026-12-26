"""What is simulated for the game's flipbooks. python sets.py <name,..|all> [cells] --out folder"""
import sys, time
from pathlib import Path
import numpy as np
import warp as wp
from PIL import Image
from fluid import DEV, Fluid, Lens, Spray, fbm, flows, look, spout

def times(n, T, e=1.6, t0=0.0): return [t0 + (T - t0) * (i / (n - 1)) ** e for i in range(n)]
def film(f, lens, ts, **k):
    shots = []
    for t in ts: f.run(t, **k); shots.append(lens.shoot())
    return shots
def ball(f, r, rough, freq, seed, edge=0.12):
    x, y, z = f.grid(); d = np.sqrt(x * x + y * y + z * z); n = fbm(f.n, freq, seed)
    return x, y, z, d, np.clip((r * (1 + rough * n) - d) / (r * edge), 0, 1), n

def blast(n, seed, count=28):
    """A fireball that swells, boils and turns into its own smoke."""
    f = Fluid(n, n, n, conf=0.5, lift=0.5, drag=0.9, rate=11.0, warm=1.3, soot=1.0, swell=1.35, cool4=1.5, cool1=0.7, stir=3.4, scale=5.0, seed=seed)
    x, y, z, d, m, q = ball(f, 0.24, 0.2, 5, seed); a = fbm(f.n, 7, seed + 50)
    v = 3.6 * m * (1 + 0.45 * a) / np.maximum(d, 0.03) * np.minimum(d / 0.2, 1.4)
    b = fbm(f.n, 6, seed + 90, 5, 0.8)
    f.put(fuel=m * np.clip(0.8 + 0.6 * b, 0.05, 2), heat=m * np.clip(0.7 + 0.45 * b, 0.1, 1.6), smoke=m * np.clip(0.6 - 0.35 * b, 0.1, 1.4), u=x * v, v=y * v, w=z * v)
    return film(f, Lens(f, 256, 26, 5, soft=0.75), times(count, 2.2, 1.9, 0.012))
def billow(n, seed, count=22):
    """A dense puff of dust that rolls up and thins out."""
    f = Fluid(n, n, n, conf=0.45, drag=0.9, stir=2.6, scale=4.5, thin=0.35, seed=seed)
    x, y, z, d, m, q = ball(f, 0.36, 0.17, 4, seed); a = [fbm(f.n, 5, seed + 9 + i) for i in range(3)]; v = 1.7 * m
    f.put(smoke=m * np.clip(1 + 0.4 * q, 0.2, 2), u=(x * 1.9 + a[0] * 0.36) * v, v=(y * 1.9 + a[1] * 0.36) * v, w=(z * 1.9 + a[2] * 0.36) * v)
    return film(f, Lens(f, 256, 17, soft=0.85), times(count, 3.2, 1.5, 0.12))
def wisp(n, seed, count=16):
    """Thin dust, torn into veils."""
    f = Fluid(n, n, n, conf=0.35, drag=0.7, stir=3.4, scale=3.4, thin=0.45, seed=seed)
    x, y, z, d, m, q = ball(f, 0.46, 0.2, 3, seed, 0.8); a = [fbm(f.n, 4, seed + 9 + i) for i in range(3)]; b = fbm(f.n, 6, seed + 30)
    f.put(smoke=m * np.clip(0.35 + 0.75 * b, 0, 2), u=(x * 0.8 + a[0] * 0.4) * m, v=(y * 0.8 + a[1] * 0.4) * m, w=(z * 0.8 + a[2] * 0.4) * m)
    return film(f, Lens(f, 256, 6.5, soft=0.8), times(count, 3.0, 1.35, 0.2))
def flame(n, seed, count=24, over=8):
    """Burning fuel, cut into a loop."""
    f = Fluid(n, n, n, ground=True, conf=0.4, lift=9.0, drag=0.25, rate=2.6, warm=2.2, soot=0.35, swell=0.25, cool4=1.1, cool1=1.5, thin=1.4, stir=2.5, scale=5.0, seed=seed)
    c = n / 2; U = f.unit
    feed = lambda f: wp.launch(spout, f.n, [c, c, 0.36 * U, 0.05 * U, 0.8 * U, 0.75, 0.55, 0.0, 0.9, 6.0 / U, f.t * 2.2, seed], [f.fuel, f.heat, f.smoke, f.u, f.v, f.w], device=DEV)
    f.run(1.6, feed=feed); step = 1 / 22
    s = film(f, Lens(f, 256, 0.9, 5.5, soft=0.7, bottom=True, half=1.0), [1.6 + step * (i + 1) for i in range(count + over)], feed=feed); out = []
    for i in range(count):
        p, w = s[i + over]; k = max(0.0, (i - (count - over) + 1) / (over + 1))
        if k > 0:
            q = s[i + over - count][0]; al = p[..., 7:8] * (1 - k) + q[..., 7:8] * k; e = np.maximum(al, 1e-3)
            p = np.concatenate([(p[..., :7] * p[..., 7:8] * (1 - k) + q[..., :7] * q[..., 7:8] * k) / e, al, (p[..., 8:] * p[..., 7:8] * (1 - k) + q[..., 8:] * q[..., 7:8] * k) / e], -1)
        out.append((p, w))
    return out + [(out[0][0], (*out[0][1][:3], out[-1][1][3] + step))]

def fingers(rng, count, k, lean, slim):
    """Directions bunched into spikes of very different width, and how far along its spike each grain flies."""
    a = rng.uniform(0, 2 * np.pi, k); s = rng.uniform(0, 1, k) ** 0.7 * lean; reach = (0.3 + 0.7 * rng.uniform(0, 1, k) ** 1.6) * (1.12 - 0.3 * s / max(lean, 1e-3)); w = (0.1 + rng.uniform(0, 1, k) ** 2) * reach; i = rng.choice(k, count, p=w / w.sum())
    d = np.stack([np.cos(a) * s, np.ones(k), np.sin(a) * s], -1); d /= np.linalg.norm(d, axis=1, keepdims=True)
    return d[i], reach[i], (slim * rng.uniform(0.25, 1.6, k) ** 1.5)[i, None]
def burst(n, seed, count=18):
    """Earth thrown up by a shell: spikes that rise, curl over and leave their dust behind."""
    rng = np.random.default_rng(seed); N = 6_000_000 if n > 150 else 2_000_000; d, reach, slim = fingers(rng, N, 130, 0.62, 0.021)
    fine = rng.uniform(0, 1, N) < 0.86; along = rng.uniform(0.03, 1, N) ** 0.8; drag = np.where(fine, rng.uniform(2.6, 9, N), rng.uniform(0.3, 1.1, N))
    d = d + rng.normal(0, 1, (N, 3)) * slim * (0.5 + 0.9 * along[:, None]); go = np.where(fine, 1.55 * (1.0 + drag), 5.1)
    v = d * (reach * along * go)[:, None]; p = d * rng.uniform(0, 0.1, (N, 1)); p[:, 1] = np.abs(p[:, 1]); p[:, [0, 2]] += rng.normal(0, 0.03, (N, 2))
    s = Spray(n, p, v, drag, np.where(fine, 1.0, 1.3) * (n / 128) ** 3 * 30 / (N / 1e5), 6.0, 0.55, 3.2, seed); s.fine = 0.13
    return sprayed(s, 5.5, count, 2.0, 1.45, 0.05)
def splash(n, seed, count=18):
    """A shell in water: a white column, a ragged crown around it, droplets and mist."""
    rng = np.random.default_rng(seed); N = 6_000_000 if n > 150 else 2_000_000; k = N * 3 // 4
    a, ra, sa = fingers(rng, k, 70, 0.24, 0.018); b, rb, sb = fingers(rng, N - k, 90, 0.85, 0.03); d = np.concatenate([a, b]); reach = np.concatenate([ra, rb * 0.55]); slim = np.concatenate([sa, sb])
    fine = rng.uniform(0, 1, N) < 0.6; along = rng.uniform(0.02, 1, N) ** 0.75; drag = np.where(fine, rng.uniform(2, 6, N), rng.uniform(0.15, 0.7, N))
    d = d + rng.normal(0, 1, (N, 3)) * slim * (0.5 + 0.9 * along[:, None]); go = np.where(fine, 1.6 * (1.0 + drag), 5.4)
    v = d * (reach * along * go)[:, None]; p = d * rng.uniform(0, 0.08, (N, 1)); p[:, 1] = np.abs(p[:, 1]); p[:, [0, 2]] += rng.normal(0, 0.035, (N, 2))
    s = Spray(n, p, v, drag, np.where(fine, 0.8, 1.3) * (n / 128) ** 3 * 30 / (N / 1e5), 7.0, 0.35, 4.0, seed); s.fine = 0.2
    return sprayed(s, 5, count, 1.7, 1.4, 0.05)
def sprayed(s, a, count, T, e, t0):
    lens = Lens(s.f, 256, a, soft=0.8, bottom=True, half=1.0); out = []
    for t in times(count, T, e, t0): s.run(t); out.append(lens.shoot())
    return out

def jet(n, seed):
    """Muzzle flash, blowing up the tile; one moment per seed."""
    out = []
    for i in range(4):
        f = Fluid(n, n, n, ground=True, conf=0.6, drag=1.5, rate=16.0, warm=1.0, soot=0.3, swell=0.9, cool4=2.0, cool1=2.0, stir=9.0, scale=6.0, seed=seed + i); c = n / 2; U = f.unit
        feed = lambda f: wp.launch(spout, f.n, [c, c, 0.085 * U, 0.06 * U, 21.0 * U, 1.3, 1.0, 0.0, 0.8, 9.0 / U, f.t * 30, seed + i], [f.fuel, f.heat, f.smoke, f.u, f.v, f.w], device=DEV)
        f.run(0.13, feed=feed, most=0.004); f.run(0.145 + 0.01 * (i % 2), most=0.004)
        out.append(Lens(f, 256, 2.0, 6.5, bottom=True, half=1.0).shoot())
    return out
def star(n, seed):
    """The flash of a shell bursting: rays from a point."""
    out = []
    for i in range(4):
        f = Fluid(n, n, n, conf=0.6, drag=3.0, stir=14.0, scale=7.0, seed=seed + i); x, y, z = f.grid(); d = np.sqrt(x * x + y * y + z * z) + 1e-3; rng = np.random.default_rng(seed + i); ray = np.zeros(f.n, 'f4'); a = fbm(f.n, 9, seed + 20 + i)
        for q in range(70):
            c = rng.normal(0, 1, 3); c /= np.linalg.norm(c); r = rng.uniform(0.3, 0.92); off = np.arccos(np.clip((x * c[0] + y * c[1] + z * c[2]) / d, -1, 1)) * d
            ray = np.maximum(ray, np.clip(1.15 - d / r, 0, 1) * np.exp(-(off / (0.012 + 0.05 * rng.uniform(0.3, 1) * (1.1 - d / r).clip(0.05, 1))) ** 2))
        h = np.clip(ray + np.clip(1.1 - d / 0.3, 0, 1) * (1 + 0.3 * a), 0, 1.3)
        f.put(heat=h, smoke=h * 0.3); f.run(0.05, most=0.005); out.append(Lens(f, 256, 2.0, 9.0, half=0.62).shoot())
    return out

SETS = {'blast': lambda n: blast(n, 3), 'blast2': lambda n: blast(n, 11), 'billow': lambda n: billow(n, 5), 'billow2': lambda n: billow(n, 21), 'wisp': lambda n: wisp(n, 7), 'wisp2': lambda n: wisp(n, 15),
        'flame': lambda n: flame(n, 2), 'flame2': lambda n: flame(n, 9), 'burst': lambda n: burst(n, 4), 'burst2': lambda n: burst(n, 12), 'splash': lambda n: splash(n, 6), 'jet': lambda n: jet(n, 1), 'star': lambda n: star(96, 1)}
HOT = {'blast': 1.6, 'blast2': 1.6, 'flame': 1.25, 'flame2': 1.25, 'jet': 1.8, 'star': 1.8}

if __name__ == '__main__':
    args = sys.argv[1:]; out = Path(args[args.index('--out') + 1]); n = int(args[1]) if args[1].isdigit() else 128
    for name in (SETS if args[0] == 'all' else args[0].split(',')):
        t = time.time(); shots = SETS[name](n); m = flows(shots)
        if name.startswith('flame'): shots, m = shots[:-1], m[:-1]
        k = len(shots); np.savez(out / f'{name}.npz', p=np.stack([s[0][..., :8] for s in shots]).astype('f2'), m=np.stack(m).astype('f2'))
        rows, cols = (1, 4) if k == 4 else (2, 8); r = 256; sheet = np.zeros((rows * r, cols * r, 3), 'u1')
        rgb = (0.17, 0.158, 0.143) if name in HOT else (0.13, 0.1, 0.07) if 'burst' in name else (0.72, 0.76, 0.8) if name == 'splash' else (0.5, 0.46, 0.4)
        for i in range(rows * cols):
            q = round(i * (k - 1) / (rows * cols - 1)); p = shots[q][0].copy()
            if name in HOT: p[..., 6] /= max(1e-3, np.quantile(p[..., 6][p[..., 7] > 0.1], 0.98))
            fade = (1 - q / k) ** 2 if name.startswith('blast') else 1
            sheet[(i // cols) * r:(i // cols + 1) * r, (i % cols) * r:(i % cols + 1) * r] = look(p, heat=HOT.get(name, 0) * fade, rgb=rgb)
        Image.fromarray(sheet).save(out / f'sim-{name}.png')
        print(name, n, f'{time.time() - t:.1f}s', 'halves', [round(float(s[1][2] / n * 2), 2) for s in shots][::6], 'heat', [round(float(s[0][..., 6].max()), 2) for s in shots][::6], 'alpha', [round(float(s[0][..., 7].max()), 2) for s in shots][::6], 'flow', round(float(np.abs(np.stack(m)).max()), 3), flush=True)
