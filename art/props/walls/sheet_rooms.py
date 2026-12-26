"""Sheet mason_rooms: 6.4 m wide. From below: two storeys of old rooms (dado, paper or tiles, bare brick with joist holes under the next floor), then small pictures of whole house walls for the far step.
python art/props/walls/sheet_rooms.py"""
import cv2
import numpy as np

import hf
from hf import look, smooth

FLOOR, HIGH = 3.25, 7.8
f = hf.Field(6.4, HIGH, seed=61)
g = f.g
fine, mid, wide = f.fbm(0.012, 1, 3), f.fbm(0.10, 2, 4), f.fbm(0.8, 3, 4)
raw = {n: (hf.lin(cv2.imread(str(hf.RAW / f'{n}.png'), cv2.IMREAD_UNCHANGED)[..., [2, 1, 0]].astype(np.float32) / 255), np.load(hf.RAW / f'{n}.npz')) for n in ('mason_brick', 'mason_plaster')}


def take(name, x, y, high=False):
    c, z = raw[name]
    a = z['h'][..., None].astype(np.float32) if high else c
    n = a.shape[0]
    return a[np.mod(((1 - y / float(z['H'])) * n).astype(int), n), np.mod((x / float(z['L']) * n).astype(int), n)]


brick, hb = take('mason_brick', f.x, f.y) * 0.9, take('mason_brick', f.x, f.y, True)[..., 0]
lime = np.array([0.36, 0.325, 0.265]) * (1 + 0.14 * fine + 0.16 * mid)[..., None]
y = np.mod(f.y, FLOOR)
second = (f.y >= FLOOR) & (f.y < 2 * FLOOR)
n = 34
u = np.mod(f.x / f.L * n, 1)
stripe = smooth(0.42, 0.5, np.abs(u - 0.5) + 0.0) + 0.6 * smooth(0.06, 0.03, np.abs(u - 0.5))
cu, cv = np.mod(f.x / f.L * n + 0.5 * np.floor(y / 0.16), 1) - 0.5, np.mod(y / 0.16, 1) - 0.5
a = np.arctan2(cv * 0.16, cu * f.L / n)
petal = smooth(0.045, 0.035, np.hypot(cu * f.L / n, cv * 0.16) / (0.72 + 0.28 * np.cos(5 * a)))
paperA = np.array([0.50, 0.485, 0.40]) * (1 - 0.13 * stripe)[..., None] * (1 - petal[..., None] * np.array([0.32, 0.45, 0.42]))
dadoA = np.array([0.215, 0.165, 0.120]) * (1 + 0.12 * mid + 0.06 * f.fbm(0.03, 7, 3, (0.4, 9)))[..., None]
railA = np.exp(-((y - 0.95) / 0.022) ** 2)
tw = 6.4 / 42
tu, tv = np.mod(f.x, tw), np.mod(y, tw)
tk = (np.floor(f.x / tw) * 7 + np.floor(y / tw) * 131).astype(int)
gap = np.minimum(np.minimum(tu, tw - tu), np.minimum(tv, tw - tv))
gone = np.random.default_rng(5).random(6000)[tk % 6000] < 0.12
tiles = np.array([0.62, 0.61, 0.57]) * (0.86 + 0.2 * np.random.default_rng(6).random(6000)[tk % 6000])[..., None] * smooth(0.001, 0.005, gap)[..., None] ** 0.6
paintB = np.array([0.49, 0.47, 0.41]) * (1 + 0.05 * fine)[..., None]
border = smooth(0.05, 0.045, np.abs(y - 2.55)) * (0.5 + 0.5 * np.sin(f.x / f.L * 6.283 * 40) * np.sign(np.sin((y - 2.55) * 60)))
paintB = paintB * (1 - border[..., None] * np.array([0.3, 0.5, 0.55]))
A = np.where((y < 0.95)[..., None], dadoA, paperA)
B = np.where((y < 1.52)[..., None], np.where(gone[..., None], lime * 0.8, tiles), paintB)
col = np.where(second[..., None], B, A)
h = 0.0004 * fine + 0.0012 * mid + 0.004 * railA * ~second
h = h + second * (y < 1.52) * (np.where(gone, -0.008, 0.0) + 0.0015 * smooth(0.001, 0.005, gap))
run = smooth(0.1, 1.2, f.fbm(0.10, 14, 3, (0.35, 7)) + 0.6 * f.noise(0.8, 15)) * smooth(0.2, 2.9, y)
col = col * (1 - 0.55 * run[..., None] * np.array([0.7, 0.82, 1.0]))
col = col * (1 - 0.45 * smooth(0.5, 0.0, y))[..., None] * (1 + 0.10 * wide)[..., None]
t = f.fbm(0.55, 16, 6) + 0.35 * f.noise(1.6, 17) - 0.35 * (y < 0.95)
torn = smooth(0.42, 0.45, t)
col = col * (1 - torn[..., None]) + lime * torn[..., None]
h = h - 0.003 * torn
bare = smooth(0.72, 0.735, t + 0.2 * smooth(2.5, 3.0, y) + 0.05 * mid)
col = col * (1 - bare[..., None]) + brick * bare[..., None]
h = h * (1 - bare) + (hb - 0.016) * bare
edge = 2.93 + 0.05 * f.fbm(0.35, 18, 5)
top = smooth(edge, edge + 0.004, y)
col = col * (1 - top[..., None]) + brick * 0.62 * top[..., None]
h = h * (1 - top) + (hb - 0.016) * top
pocket = (np.abs(np.mod(f.x, 6.4 / 8) - 0.4) < 0.075) & (np.abs(y - 3.10) < 0.10)
col = np.where(pocket[..., None], np.array([0.012, 0.011, 0.010]), col)
soot = smooth(-0.2, 1.1, f.fbm(0.7, 19, 4) + 0.9 * (y / FLOOR - 0.5)) * 0.5
col = col * (1 - soot[..., None])
rough = np.where(second & (y < 1.52) & ~gone, 0.35, 0.85) + 0.05 * mid


def wall(face, back):
    m = (f.y >= 2 * FLOOR) & (f.x >= back * 1.6) & (f.x < (back + 1) * 1.6)
    x, yy = (f.x[m] - back * 1.6) * 4 - 3.2, (f.y[m] - 2 * FLOOR) / (HIGH - 2 * FLOOR) * 9.8
    c = face(x, yy)
    fl = np.minimum(np.floor(yy / FLOOR), 2)
    q, r = np.abs(np.abs(x) - 1.6), yy - fl * FLOOR
    hole = (q < 0.575) & (r > 0.95) & (r < 2.70)
    s = (q < 0.75) * np.clip(1 - (r - 2.70) / 1.6, 0, 1) * (r >= 2.70) + (q < 0.75) * np.clip(1 - (r + FLOOR - 2.70) / 1.6, 0, 1) * (r < 0.95) * (fl > 0)
    c = c * (1 - 0.5 * s[:, None])
    c = np.where((np.abs(r - 0.90) < 0.05)[:, None] & (q < 0.75)[:, None], 0.42, c)
    col[m] = np.where(hole[:, None], np.array([0.045, 0.048, 0.052]), c)
    h[m], rough[m] = 0, 0.9


wall(lambda x, y: take('mason_plaster', x, y), 0)
wall(lambda x, y: take('mason_brick', x, y) * 0.9, 1)
rooms = col.copy()


def room(x, y):
    k = np.minimum((np.mod(y, FLOOR) / HIGH * f.m).astype(int), f.m - 1)
    return rooms[f.m - 1 - k, np.clip(((x + 3.2) / 6.4 * f.n).astype(int), 0, f.n - 1)]


wall(room, 2)
m = (f.y >= 2 * FLOOR) & (f.x >= 4.8)
col[m] = np.array([0.016, 0.015, 0.014]) * (1 + 0.3 * fine[m])[:, None]
h[m] = 0
hf.write('mason_rooms', f, h, np.clip(col, 0, 1), np.clip(rough, 0.05, 1), ao=f.occlusion(h, 0.03), strength=1.2)
hf.shade('mason_rooms', hf.RAW.parent / 'look' / 'mason_rooms.jpg')
