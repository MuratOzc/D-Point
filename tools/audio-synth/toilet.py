import json
import os
import re
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import SR, bp, burst, db, hp, lp, momentary, noise, reson, rms, rng, secs, thump
from registry import finish

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'audio')
MANIFEST = os.path.join(ROOT, 'src', 'content', 'sounds', 'manifest.ts')


def glide(points, n):
    t = np.arange(n) / SR
    return np.interp(t, [p[0] for p in points], [p[1] for p in points])


def tract(x, tracks, width):
    out = np.zeros(len(x))
    for (path, gain), w in zip(tracks, width):
        f = glide(path, len(x))
        r = np.exp(-np.pi * w / SR)
        c, y1, y2 = 2 * r * np.cos(2 * np.pi * f / SR), 0.0, 0.0
        y = np.empty(len(x))
        for i in range(len(x)):
            v = (1 - r) * x[i] + c[i] * y1 - r * r * y2
            y[i] = v
            y2, y1 = y1, v
        out += y / rms(y) * db(gain)
    return out


def toilet_honk():
    out = []
    for k, (base, long, wob) in enumerate(((205, 0.95, 7.5), (172, 1.1, 6.2), (236, 0.85, 9.0))):
        r, n = rng(f'honk{k}'), secs(long)
        t = np.arange(n) / SR
        pitch = base * glide([(0, 0.72), (0.06, 1.35), (0.22, 1.0), (long * 0.7, 1.12), (long, 0.55)], n) * (1 + 0.11 * np.sin(2 * np.pi * wob * t + 0.4) * np.minimum(1, t / 0.12))
        ph = np.cumsum(pitch) / SR
        saw = 2 * (ph % 1) - 1
        reed = np.tanh(3 * saw) * 0.7 + np.sign(np.sin(2 * np.pi * ph)) * 0.3 + r.standard_normal(n) * 0.05
        q = long / 3
        wah = lambda lo, hi: [(0, lo), (0.05, hi), (q, lo), (q * 1.45, hi), (q * 2, lo * 1.1), (q * 2.4, hi), (long, lo)]
        v = tract(reed, [(wah(340, 860), 0), (wah(820, 1500), -4), ([(0, 2500), (long, 2300)], -13)], (90, 120, 200))
        env = np.minimum(1, t / 0.012) * np.minimum(1, (long - t) / 0.12) ** 1.4 * (0.72 + 0.28 * np.sin(2 * np.pi * wob * t) ** 2)
        y = np.concatenate([v * env, np.zeros(secs(0.12))])
        out.append(finish(hp(y, 90), 5, 0.1))
    return out


def bubbles(n, r, count, start, end, lo, hi):
    out = np.zeros(n)
    for _ in range(count):
        at, d, f = secs(r.uniform(start, end)), r.uniform(0.03, 0.1), r.uniform(lo, hi)
        m = secs(d)
        t = np.arange(m) / SR
        x = np.sin(2 * np.pi * (f * t + f * 5 * t * t)) * np.exp(-t / d * 4) * np.minimum(1, t / 0.003) * r.uniform(0.3, 1)
        e = min(n, at + m)
        out[at:e] += x[: e - at]
    return out


def rush(n, r, points, swirl):
    t = np.arange(n) / SR
    low = bp(noise(n, r), 160, 900)
    high = bp(noise(n, r), 900, 5200)
    env = glide(points, n)
    turn = 0.75 + 0.25 * np.sin(2 * np.pi * (swirl * t + 1.4 * t * t))
    return (low / rms(low) * 0.8 * turn + high / rms(high) * 0.55 * (1.7 - turn)) * env


def toilet_flush():
    out = []
    for k in range(2):
        r, long = rng(f'flush{k}'), 2.3
        n = secs(long)
        y = rush(n, r, [(0, 0), (0.05, 0.5), (0.2, 1), (1.0, 0.85), (1.6, 0.3), (2.1, 0.05), (long, 0)], 3.0 + k)
        y += 1.6 * bubbles(n, r, 34, 0.7, 2.05, 130, 420) + 0.4 * burst(n, r, [None, -14, -8, -4, -4, -6, -9, -12, None, None][:10], [0.05] * 10)
        gulp = bubbles(n, r, 3, 1.75, 1.95, 90, 150)
        out.append(finish(hp(y + 2.2 * gulp, 60), 4, 0.25))
    return out


def toilet_burst():
    out = []
    for k in range(2):
        r, long = rng(f'burst{k}'), 4.2
        n = secs(long)
        bang = burst(n, r, [2, 3, 2, 0, -2, -4, -6, -9, -12, -16], [0.9, 0.8, 0.6, 0.5, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15])
        china = np.zeros(n)
        for _ in range(38):
            at, f, d = secs(0.03 + r.exponential(0.45)), r.uniform(1400, 6500), r.uniform(0.03, 0.12)
            m = min(secs(d * 3), n - at)
            if m > 0:
                t = np.arange(m) / SR
                china[at:at + m] += (np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * f * 1.62 * t)) * np.exp(-t / d) * r.uniform(0.2, 1)
        y = 1.5 * bang / rms(bang[: secs(0.4)]) + 0.5 * rush(n, r, [(0, 0.2), (0.12, 1.5), (1.2, 1.1), (2.6, 0.5), (3.6, 0.1), (long, 0)], 2.2) + 0.5 * china + 1.3 * bubbles(n, r, 60, 0.9, 3.7, 90, 380)
        out.append(finish(hp(y, 35), 5, 0.3))
    return out


if __name__ == '__main__':
    import subprocess
    text = open(MANIFEST, encoding='utf8').read()
    for make in (toilet_honk, toilet_flush, toilet_burst):
        rows = []
        for i, x in enumerate(make()):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '72k', '-map_metadata', '-1', '-fflags', '+bitexact', os.path.join(OUT, f'{make.__name__}_{i + 1}.ogg')], input=x.astype(np.float32).tobytes(), check=True)
            rows.append([round(float(momentary(x)), 1), round(len(x) / SR, 3)])
        text = re.sub(rf'  "{make.__name__}": .*\n', '', text)
        text = text.replace('export const MANIFEST = {\n', 'export const MANIFEST = {\n' + f'  "{make.__name__}": {json.dumps(rows)},\n')
        print(make.__name__, rows)
    open(MANIFEST, 'w', encoding='utf8', newline='\n').write(text)
