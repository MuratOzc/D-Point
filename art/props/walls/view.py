"""Quick look at wall pieces without Blender or browser: draws triangles with their sheets, sun and sky, on flat ground."""
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

import hf
import wl

_sheet = {}


def sheet(name):
    if name not in _sheet:
        if name == 'mason_bits':
            wl.bits()
        a, b = (cv2.imread(str(hf.RAW / f'{name}{k}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255 for k in ('', '_n'))
        a[..., :3] = hf.lin(a[..., [2, 1, 0]])
        l = [np.concatenate([a, b[..., [2, 1, 0, 3]]], -1)]
        while l[-1].shape[0] > 4:
            l.append(cv2.resize(l[-1], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) if l[-1].shape[2] <= 4 else np.dstack([cv2.resize(l[-1][..., i:i + 4], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) for i in (0, 4)]))
        _sheet[name] = l
    return _sheet[name]


def draw(path, soup, eye, to, size=(1600, 800), fov=40, sun=(-0.55, 0.62, 0.56), ground=(0.075, 0.080, 0.040)):
    w, h = size[0] * 2, size[1] * 2
    eye, to = np.array(eye, float), np.array(to, float)
    f = (to - eye) / np.linalg.norm(to - eye)
    r = np.cross(f, [0, 1, 0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    k = h / 2 / np.tan(np.radians(fov) / 2)
    col = np.zeros((h, w, 3), np.float32)
    dep = np.full((h, w), 1e9, np.float32)
    s = np.array(sun, float)
    s /= np.linalg.norm(s)
    py, px = np.mgrid[0:h, 0:w]
    ray = f + ((px - w / 2) / k)[..., None] * r + ((h / 2 - py) / k)[..., None] * u
    t = np.where(ray[..., 1] < -1e-4, -eye[1] / np.minimum(ray[..., 1], -1e-4), 1e9)
    hit = t < 60
    dep[hit] = t[hit]
    col[:] = (0.40, 0.52, 0.70)
    at = eye + ray * t[..., None]
    spot = 1 + 0.25 * np.sin(at[..., 0] * 9) * np.sin(at[..., 2] * 11)
    col[hit] = (np.array(ground) * spot[..., None] * (3.0 * s[1] + 0.8))[hit]
    flat = np.zeros((900, 1600), np.uint8)
    foot = soup.p - s * (soup.p[..., 1:2] / s[1])
    for tri in foot[(soup.p[..., 1] > -0.01).any(1)]:
        cv2.fillConvexPoly(flat, np.round((tri[:, [0, 2]] * 80 + [800, 450])).astype(np.int32), 1)
    gx, gz = np.clip(at[..., 0] * 80 + 800, 0, 1599).astype(int), np.clip(at[..., 2] * 80 + 450, 0, 899).astype(int)
    col[hit & (flat[gz, gx] > 0)] *= 0.32
    cam = (soup.p - eye) @ np.stack([r, u, f], 1)
    for i in range(len(soup)):
        c = cam[i]
        if c[:, 2].min() < 0.1:
            continue
        x, y = c[:, 0] / c[:, 2] * k + w / 2, h / 2 - c[:, 1] / c[:, 2] * k
        area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
        if area >= -1e-6:
            continue
        x0, x1, y0, y1 = max(int(x.min()), 0), min(int(x.max()) + 2, w), max(int(y.min()), 0), min(int(y.max()) + 2, h)
        if x0 >= x1 or y0 >= y1:
            continue
        X, Y = px[y0:y1, x0:x1] + 0.5, py[y0:y1, x0:x1] + 0.5
        a = ((x[1] - X) * (y[2] - Y) - (x[2] - X) * (y[1] - Y)) / area
        b = ((x[2] - X) * (y[0] - Y) - (x[0] - X) * (y[2] - Y)) / area
        m = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6)
        if not m.any():
            continue
        bc = np.stack([a[m], b[m], 1 - a[m] - b[m]], -1) / c[:, 2]
        z = 1 / bc.sum(-1)
        bc = bc * z[:, None]
        yy, xx = np.nonzero(m)
        yy, xx = yy + y0, xx + x0
        near = z < dep[yy, xx]
        if not near.any():
            continue
        yy, xx, bc, z = yy[near], xx[near], bc[near], z[near]
        dep[yy, xx] = z
        uv = bc @ soup.t[i]
        ta = abs(np.cross(soup.t[i, 1] - soup.t[i, 0], soup.t[i, 2] - soup.t[i, 0]))
        mips = sheet(soup.s[i])
        lod = int(np.clip(np.round(0.5 * np.log2(max(ta * 1024 ** 2, 1e-9) / abs(area)) + 0.2), 0, len(mips) - 1))
        im = mips[lod]
        n = im.shape[0]
        tx = im[np.mod(np.floor((1 - uv[:, 1]) * n).astype(int), n), np.mod(np.floor(uv[:, 0] * n).astype(int), n)]
        N, G = bc @ soup.n[i], bc @ soup.g[i]
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        T = G[:, :3] - N * (G[:, :3] * N).sum(1, keepdims=True)
        T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        B = np.cross(N, T) * np.sign(G[:, 3:])
        q = tx[:, 4:6] * 2 - 1
        nn = T * q[:, :1] + B * q[:, 1:2] + N * np.sqrt(np.clip(1 - (q ** 2).sum(1, keepdims=True), 0, 1))
        d = np.clip(nn @ s, 0, 1) * (N @ s > 0)
        base = tx[:, :3] * (bc @ soup.c[i])
        col[yy, xx] = base * (d[:, None] * np.array([3.0, 2.8, 2.5]) + (0.55 + 0.35 * nn[:, 1:2]) * tx[:, 7:8] * np.array([0.75, 0.85, 1.0]))
    col = cv2.resize(col / (1 + 0.25 * col), size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(path), (hf.srgb(np.clip(col, 0, 1))[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])


def draw_all(jobs):
    """Several pictures at once: [(path, soup, eye, to, options), ...]."""
    with ProcessPoolExecutor(min(4, len(jobs))) as pool:
        list(pool.map(_one, jobs))


def _one(job):
    path, soup, eye, to, more = job
    draw(path, soup, eye, to, **more)
