"""Sheet mason_brick: 2.6 x 2.6 m of old brickwork in English bond, lime mortar, spalled and shot at. python art/props/walls/sheet_brick.py"""
import numpy as np

import hf
from hf import look, smooth

f = hf.Field(2.6, 2.6, seed=5)
g = f.g
ROWS, LONG = 34, 0.26
T = f.H / ROWS
wx, wy = 0.0035 * f.fbm(0.25, 3, 3) + 0.0015 * f.fbm(0.03, 5, 3), 0.004 * f.fbm(0.5, 4, 3) + 0.0014 * f.fbm(0.03, 6, 3)
yy = np.mod(f.y + wy, f.H)
r = np.minimum((yy / T).astype(int), ROWS - 1)
odd = r % 2
w = np.where(odd, LONG / 2, LONG)
xx = np.mod(f.x + wx + np.where(odd, LONG / 4, 0) + g.uniform(-0.006, 0.006, ROWS)[r], f.L)
c = (xx / w).astype(int)
who = r * 40 + c
N = ROWS * 40
dx, dy = xx - (c + 0.5) * w, yy - (r + 0.5) * T
pick = lambda a, b: g.uniform(a, b, N)[who].astype(np.float32)
flag = lambda q: (g.uniform(0, 1, N) < q)[who]

joint = 0.0052 + pick(-0.0012, 0.0016)
ex, ey = w / 2 - joint - np.abs(dx), T / 2 - joint - np.abs(dy)
rr = 0.006
d = np.minimum(np.minimum(ex, ey), rr) - np.hypot(np.clip(rr - ex, 0, None), np.clip(rr - ey, 0, None)) + np.minimum(rr, np.maximum(rr - np.minimum(ex, ey), 0))
d = np.where((ex < rr) & (ey < rr), rr - np.hypot(rr - ex, rr - ey), np.minimum(ex, ey))
fine, mid = f.fbm(0.012, 11, 4), f.fbm(0.05, 12, 4)
d = d - 0.0028 * np.clip(mid + 0.2, 0, None) - 0.0012 * np.clip(fine, 0, None)
corner = np.zeros_like(d)
for sx in (-1, 1):
    for sy in (-1, 1):
        cut = flag(0.13) * pick(0.012, 0.045)
        corner = np.maximum(corner, smooth(0, 0.022, cut * (1 + 0.6 * mid) - (w / 2 - sx * dx) - (T / 2 - sy * dy)))
inside = smooth(-0.0010, 0.0050, d)
face = pick(-0.0045, 0.0035) + dx * pick(-0.02, 0.02) + dy * pick(-0.05, 0.05) - 0.0014 * (1 - smooth(0, 0.006, d)) + 0.0008 * fine
spall = np.clip(smooth(0.0, 0.35, np.where(flag(0.12), 0.45, -0.75) + 0.8 * f.fbm(0.11, 13, 4) + 0.5 * f.noise(0.9, 14) - 0.12), 0, 1)
face = face - spall * (0.012 + 0.008 * mid + 0.003 * fine) - corner * 0.016
lost = flag(0.012) & (odd == 1)
face = np.where(lost, -0.07 + 0.01 * mid, face)
wash = smooth(-0.1, 0.9, f.fbm(0.6, 15, 3) + 0.3 * f.noise(0.15, 16))
bed = -0.0035 - 0.006 * wash + 0.0018 * fine + 0.0015 * f.fbm(0.03, 17, 2)
h = bed * (1 - inside) + face * inside
h = np.where(lost, np.minimum(h, face), h)

tone = g.choice(8, N, p=[0.2, 0.2, 0.17, 0.14, 0.1, 0.08, 0.06, 0.05])[who]
pal = np.array([[0.205, 0.084, 0.055], [0.175, 0.072, 0.050], [0.235, 0.105, 0.066], [0.160, 0.078, 0.058], [0.255, 0.132, 0.084], [0.115, 0.058, 0.047], [0.085, 0.055, 0.050], [0.265, 0.165, 0.112]])
tc, tr = look('stone', f.x + pick(0, 9), f.y + pick(0, 9), 0.6)
grain = 0.45 + 0.55 * tc.mean(-1, keepdims=True) / tc.mean()
col = pal[tone] * pick(0.8, 1.2)[..., None] * grain * (1 + 0.10 * fine + 0.12 * mid)[..., None]
fresh = np.array([0.315, 0.142, 0.080]) * (1 + 0.2 * fine + 0.15 * mid)[..., None]
raw = np.clip(spall * 0.75 + corner * 0.9, 0, 1)[..., None]
col = col * (1 - raw) + fresh * raw
lime = np.array([0.275, 0.250, 0.205]) * (1 + 0.18 * fine + 0.2 * f.fbm(0.2, 18, 3) - 0.35 * wash)[..., None]
col = col * inside[..., None] + lime * (1 - inside)[..., None]
smear = smooth(0.55, 0.95, f.fbm(0.16, 19, 4) + 0.45 * f.noise(0.8, 20)) * 0.55 * (1 - raw[..., 0])
col = col * (1 - smear[..., None]) + np.array([0.44, 0.41, 0.36]) * smear[..., None]
grime = smooth(-0.1, 1.0, f.fbm(0.5, 21, 4, (0.6, 1.6))) * 0.55
col = col * (1 - grime[..., None] * np.array([0.8, 0.86, 0.92]))
col = np.where(lost[..., None], np.array([0.05, 0.035, 0.028]) * (1 + 0.4 * mid)[..., None], col)
moss = smooth(0.45, 0.9, f.fbm(0.22, 22, 4) + 0.5 * f.noise(0.9, 23) + 0.35 * (1 - inside)) * smooth(-0.3, 0.3, fine + 0.2)
col = col * (1 - 0.75 * moss[..., None]) + np.array([0.070, 0.082, 0.028]) * 0.75 * moss[..., None]
rough = np.clip(0.88 + 0.06 * mid - 0.05 * (tr - tr.mean()) / tr.std() * 0.5, 0.6, 1)
h, col, rough = hf.scars(f, h, col, rough, 34, 0.016, 31, np.array([0.36, 0.17, 0.10]))
h, col, rough = hf.scars(f, h, col, rough, 5, 0.05, 32, np.array([0.34, 0.16, 0.095]))
hf.write('mason_brick', f, h, np.clip(col, 0, 1), rough, ao=f.occlusion(h, 0.05) * (0.75 + 0.25 * f.occlusion(h, 0.15)))
if __name__ == '__main__':
    hf.shade('mason_brick', hf.RAW.parent / 'look' / 'mason_brick.jpg')
