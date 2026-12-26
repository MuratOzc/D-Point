import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { castHead } from '../../src/view/vehicles/ww2/toilet/cast.ts';
import { BAG, EYE, LID_R, MOUTH, along, cells, earAt, fbm, flesh, foldAt, gape, lipLine, mix, noise, normal, slit, step, type P3 } from '../../src/view/vehicles/ww2/toilet/flesh.ts';
import { hairy } from '../../src/view/vehicles/ww2/toilet/head.ts';

const { abs, exp, hypot, max, min, sin, cos, atan2 } = Math, N = Number(process.argv[2] ?? 2048), OUT = fileURLToPath(new URL('../../public/assets/vehicles/', import.meta.url)), HANDS = 7;
const bell = (x: number, w: number) => exp(-((x / w) ** 2)), clamp = (x: number, a = 0, b = 1) => min(b, max(a, x)), ridge = (x: number, y: number, z: number, n = 3) => 1 - abs(2 * fbm(x, y, z, n) - 1);
const MOLES: [P3, number][] = [[[-4.7, -3.6, 7.2], 0.17], [[2.1, -9.6, 8.4], 0.13], [[5.9, 3.3, 4.8], 0.11], [[-1.6, 4.9, 8.4], 0.1], [[-3.4, -15.2, 3.6], 0.2], [[3.9, -21, 3.0], 0.14]];

const lips = (x: number, y: number, z: number) => {
  const ax = abs(x), m = y - lipLine(x), g = gape(x), t = min(1, ax / MOUTH), body = (1 - t ** 3.5) ** 0.6, up = 0.5 * body * (1 - 0.18 * bell(ax, 0.35) + 0.12 * bell(ax - 0.75, 0.5)), low = 0.72 * body, w = 0.1;
  return z > 4 && ax < MOUTH + 0.1 ? max(step(up + w, up - w, m - g) * step(-1, -0.4, m - g + 0.5), step(low + w, low - w, -m - g) * step(-1, -0.4, -m - g + 0.5)) * step(1.0, 0.9, t) : 0;
};
const beard = (x: number, y: number, z: number) => {
  const ax = abs(x), line = mix(-2.6, -7.0, clamp((z - 0.5) / 6.8) ** 0.8), cheek = step(line + 0.9, line - 1.1, y + (fbm(x, y, z, 2) - 0.5) * 1.4) * step(-2.2, 2.2, z + (fbm(x * 0.8, y * 0.8, z, 2) - 0.5) * 4), lip = step(3.9, 3.0, ax) * step(-4.7, -5.4, y) * step(6, 7.5, z) * (1 - 0.6 * bell(x, 0.3));
  return max(cheek, lip) * step(-19.5, -13.5, y + (fbm(x * 0.6, 3, z * 0.6, 2) - 0.5) * 4) * (1 - 0.8 * bell(hypot(ax - 2.3, y + 9.4), 0.7));
};
interface Skin { c: P3; h: number; r: number; ao: number; }
function skin(x: number, y: number, z: number, n: P3): Skin {
  const ax = abs(x), big = fbm(x * 0.33 + 5, y * 0.33, z * 0.33, 4), mid = fbm(x * 1.4, y * 1.4 + 3, z * 1.4, 4), fine = fbm(x * 6, y * 6, z * 6, 3), front = step(1, 5, z);
  let R = 199 + 24 * (big - 0.5) + 22 * (mid - 0.5), G = 160 + 34 * (big - 0.5) + 30 * (mid - 0.5), B = 138 + 34 * (big - 0.5) + 28 * (mid - 0.5), h = 0.035 * (mid - 0.5) + 0.012 * (fine - 0.5), r = 0.5 + 0.12 * (mid - 0.5);
  const tint = (k: number, q: P3) => { R = mix(R, q[0], k); G = mix(G, q[1], k); B = mix(B, q[2], k); };
  const [ea, eb] = earAt(ax, y, z), er = hypot(ax - EYE[0], y, z - EYE[2]), ear = z < 3 && ax > 5.6 ? step(1.5, 0.8, hypot(ea / 2.2, eb / 3.6)) : 0;
  tint(0.42 * bell(hypot(x, y + 3.7, (z - 10.6) * 0.8), 1.5) * (0.7 + 0.6 * mid), [186, 92, 78]);
  tint(0.4 * bell(hypot(ax - 1.5, y + 4.4), 0.7) * front, [170, 80, 70]);
  tint(0.34 * bell(hypot(ax - 4.4, (y + 3.3) * 1.2, z - 7), 2.1) * (0.4 + 1.2 * mid), [196, 104, 88]);
  tint(0.32 * bell(y + 10.4, 1.2) * front * mid * 1.6, [190, 106, 92]);
  tint(0.5 * ear * (0.6 + 0.6 * mid), [188, 96, 82]);
  tint(0.1 * step(-11, -15, y) * step(1, 4, z) * (0.3 + 1.4 * mid), [186, 98, 82]);
  tint(0.2 * step(2.6, 5, y), [212, 176, 138]);
  const blot = step(0.52, 0.86, fbm(x * 0.8 + 31, y * 0.8, z * 0.8, 4)); tint(0.42 * blot, [186, 106, 86]);
  const [bag, bt] = along(ax, y, BAG), dark = front * max(0.75 * bell(bag - 0.25, 0.62) * step(1.02, 0.85, abs(bt - 0.45) * 2), 0.62 * step(2.35, 1.35, er) * step(1.3, 1.5, er));
  tint(dark * (0.72 + 0.4 * mid), [98, 62, 66]);
  tint(0.45 * bell(hypot(ax - 1.85, y - 0.5, (z - 7.4) * 0.7), 0.8), [96, 54, 62]);
  const rim = z > 6 && er < LID_R + 0.25 ? step(0.17, 0.02, slit(ax, y)) : 0; tint(0.75 * rim, [178, 74, 70]);
  const [fold, ft] = foldAt(ax, y, z); tint(0.32 * bell(fold, 0.32) * sin(Math.PI * ft), [130, 66, 58]);

  const vein = (k: number, f: number, sharp: number, off: number) => k * clamp((ridge(x * f + off, y * f * 0.62, z * f + off, 3) - 1 + 1 / sharp) * sharp) ** 1.6;
  const temple = bell(hypot(ax - 6.4, y - 3.6, (z - 4.2) * 0.8), 2.5), neck = step(-12, -15, y), blue = vein(0.75 * temple + 0.22 * neck * step(2.4, 4.5, ax) + 0.42 * bell(hypot(x - 1.2, y - 6.4, (z - 8) * 0.4), 1.6) + 0.35 * bell(er - 1.9, 0.6) * front, 0.62, 26, 3);
  tint(0.72 * blue, [104, 98, 116]); h += 0.05 * blue;
  const red = vein(1.0 * bell(hypot(x, y + 3.9, z - 10), 1.8) + 0.8 * bell(hypot(ax - 4.2, y + 3.0, z - 7.4), 1.7) + 0.3 * dark, 2.7, 22, 40); tint(0.6 * red, [158, 40, 44]);

  const oily = max(bell(hypot(x, y + 2, z - 10), 2.4), 0.8 * bell(hypot(x * 0.5, y - 4.4, (z - 8.5) * 0.7), 2.2), 0.5 * bell(hypot(ax - 4.4, y + 3, z - 7), 1.5)); r -= 0.17 * oily;
  const pf = mix(5.2, 3.9, bell(hypot(ax * 0.45, y + 3.2, z - 9), 2.6)) , [p1, p2, id] = cells(x * pf, y * pf, z * pf), pore = bell(p1, 0.23) * (0.35 + 0.9 * id) * (0.45 + 1.1 * bell(hypot(ax * 0.5, y + 3.2, z - 9), 2.6)), web = bell(p2 - p1, 0.13);
  const seen = 1 - ear * 0.6; h -= seen * (0.017 * pore + 0.006 * web); tint(0.3 * pore * seen, [120, 62, 50]); r += 0.1 * pore;

  const wrinkle = (d: number, w: number, k: number) => { const g = bell(d, w) * k; h -= 0.055 * g; tint(0.26 * g, [128, 66, 56]); };
  const wave = (f: number, a: number) => (fbm(x * f, y * 0.4 + 7, z * f, 3) - 0.5) * a;
  if (z > 3) for (const [q, k] of [[3.35, 0.8], [4.3, 1], [5.25, 0.95], [6.2, 0.6]] as const) wrinkle(y - q + 0.035 * x * x * 0.6 - wave(0.5, 1.9), 0.13, 0.7 * k * step(5.4, 3.4, ax) * step(0.3, 0.55, fbm(x * 0.7, q * 9, 0, 2)));
  if (z > 6) for (const o of [0.42, 0.72]) wrinkle(ax - o - wave(1, 0.3), 0.06, 0.8 * bell(y - 1.9, 0.75));
  if (er > 1.5 && ax > EYE[0] + 1.2 && z > 2) { const a = atan2(y + 0.2, hypot(ax - EYE[0] - 0.9, (z - 6.6) * 0.8)), d = hypot(ax - EYE[0] - 0.9, y + 0.2, (z - 6.6) * 0.8), s = sin(a * 9 + wave(1.2, 2.5)); wrinkle(1 - s, 0.12, step(0.9, 1.4, d) * step(3.4, 1.8, d) * step(1.15, 0.7, abs(a))); }
  if (z > 5 && y < 0) { for (const o of [0.1, 0.46]) wrinkle(bag - o - wave(1.1, 0.75), 0.06, 0.55 * step(1.5, 1.8, er) * step(1, 0.75, bt) * step(0.02, 0.2, bt) * step(0.38, 0.6, fbm(x * 1.1, y * 1.1 + o * 30, z, 2))); wrinkle(fold - 0.55 - wave(1, 0.4), 0.07, 0.5 * sin(Math.PI * ft)); wrinkle(fold - 1.05 - wave(1, 0.5), 0.06, 0.4 * sin(Math.PI * ft) * step(4.2, 5, ax)); }
  if (y < -12) for (const q of [-14.4, -17.0, -20.3, -21.0, -24.8, -27.4]) wrinkle(y - q + 0.6 * cos(x * 0.35 + q) - wave(0.35, 2.4), 0.12, 1.1 * step(-3, 2, z) * step(0.35, 0.6, fbm(x * 0.5, q * 3, z * 0.5, 2)));
  h += 0.01 * (ridge(x * 3.4, y * 3.4, z * 3.4, 2) - 0.7) * (1 + step(-11, -14, y));

  const lip = lips(x, y, z);
  if (lip > 0) {
    const crack = ridge(x * 5.5, y * 0.7, 3, 2) ** 5, flake = step(0.58, 0.7, fbm(x * 5, y * 5, z * 5, 3)), m = abs(y - lipLine(x)) - gape(x);
    tint(lip * 0.8, [166 + 26 * (mid - 0.5), 100 + 30 * (mid - 0.5), 86 + 24 * (mid - 0.5)]); tint(lip * 0.42 * crack, [84, 30, 32]); tint(lip * 0.32 * flake, [206, 160, 146]); tint(lip * step(0.16, -0.05, m), [96, 30, 32]);
    h = mix(h, -0.022 * crack + 0.01 * flake, lip); r = mix(r, 0.3 + 0.25 * flake, lip);
  }
  const hair = beard(x, y, z) * (1 - lip);
  if (hair > 0.01) {
    tint(0.3 * hair, [116, 108, 108]);
    const f = 11;
    for (const off of [0, 17.3, 41.9]) { const [d, , q] = cells(x * f + off, (y + 0.15 * z) * f * 0.55 + off, z * f), dot = step(0.25 + 0.12 * q, 0.08, d) * step(0.1, 0.55, hair * (0.5 + 0.7 * q)); tint(0.62 * dot, [66, 54, 50]); h += 0.014 * dot; }
    r += 0.06 * hair;
  }
  const scalp = hairy(x, y, z) * (1 - ear);
  if (scalp > 0.01) { const f = 8, [d, , q] = cells(x * f, y * f, z * f); tint(0.62 * scalp, [80, 60, 52]); tint(0.75 * step(0.4, 0.15, d) * step(0.05, 0.6, scalp * (0.5 + q)), [30, 22, 18]); }
  const brow = z > 4 ? (() => { const t = clamp((ax - 0.75) / 5), c = 1.75 + 1.25 * sin(Math.PI * (0.1 + 0.62 * t)) - 0.55 * t ** 3; return bell(y - c, 0.62 * (1 - 0.5 * t)) * step(0.4, 1, ax) * step(6, 5, ax); })() : 0; tint(0.36 * brow, [84, 60, 52]);
  for (const [at, s] of MOLES) { const d = hypot(x - at[0], y - at[1], (z - at[2]) * 0.45) / s, k = step(1.15, 0.7, d + 0.3 * (fine - 0.5)); tint(0.85 * k, [84, 48, 38]); h += 0.05 * k * (1 - 0.6 * min(1, d)); }
  tint(0.12 * step(0.66, 0.72, fbm(x * 2.2 + 9, y * 2.2, z * 2.2, 2)) * step(-3, 1, y), [150, 96, 66]);
  let ao = 1; for (const [s, k] of [[0.25, 0.2], [0.7, 0.24], [1.6, 0.26], [3.4, 0.24]] as const) ao -= k * clamp(1 - flesh(x + n[0] * s, y + n[1] * s, z + n[2] * s) / s);
  R *= mix(0.42, 1, ao); G *= mix(0.27, 1, ao); B *= mix(0.28, 1, ao);
  if (er < LID_R + 0.35 && z > 6) r = mix(r, 0.24, step(0.3, 0.05, slit(ax, y)));
  return { c: [R, G, B], h, r: clamp(r, 0.2, 0.9), ao };
}

if (isMainThread) {
  const t0 = performance.now(), m = castHead(1.25), P = new Float32Array(new SharedArrayBuffer(N * N * 12)).fill(1e6), col = new Uint8Array(new SharedArrayBuffer(N * N * 3)), rou = new Uint8Array(new SharedArrayBuffer(N * N * 3)), H = new Float32Array(new SharedArrayBuffer(N * N * 4));
  const solid = new Uint8Array(N * N);
  for (let t = 0; t < m.idx.length; t += 3) {
    const f = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    if (f.some((v) => m.uv[v * 2 + 1] < 0.04)) continue;
    const q = f.map((v) => [m.uv[v * 2] * N, (1 - m.uv[v * 2 + 1]) * N]), [a, b, c] = q, area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (abs(area) < 1e-9) continue;
    for (let y = Math.floor(min(a[1], b[1], c[1])) - 1; y <= max(a[1], b[1], c[1]) + 1; y++) for (let x = Math.floor(min(a[0], b[0], c[0])) - 1; x <= max(a[0], b[0], c[0]) + 1; x++) {
      if (y < 0 || y >= N) continue;
      const X = x + 0.5, Y = y + 0.5, u = ((b[0] - X) * (c[1] - Y) - (c[0] - X) * (b[1] - Y)) / area, v = ((c[0] - X) * (a[1] - Y) - (a[0] - X) * (c[1] - Y)) / area, w = 1 - u - v, o = (y * N + ((x % N) + N) % N) * 3, slack = -0.35;
      if (u < slack || v < slack || w < slack || (P[o] < 1e5 && min(u, v, w) < 0)) continue;
      const px = u * m.pos[f[0] * 3] + v * m.pos[f[1] * 3] + w * m.pos[f[2] * 3], pz = u * m.pos[f[0] * 3 + 2] + v * m.pos[f[1] * 3 + 2] + w * m.pos[f[2] * 3 + 2];
      if (P[o] < 1e5 && min(u, v, w) >= 0 && solid[o / 3] && hypot(px, pz - 0.6) < hypot(P[o], P[o + 2] - 0.6)) continue;
      solid[o / 3] = min(u, v, w) >= 0 ? 1 : 0;
      for (let k = 0; k < 3; k++) P[o + k] = u * m.pos[f[0] * 3 + k] + v * m.pos[f[1] * 3 + k] + w * m.pos[f[2] * 3 + k];
    }
  }
  await Promise.all(Array.from({ length: HANDS }, (_, hand) => new Promise<void>((ok, bad) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { P, col, rou, H, N, hand }, argv: process.argv.slice(2) }); w.on('message', () => ok()); w.on('error', bad); })));
  const nor = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x, l = y * N + ((x + N - 1) % N), r = y * N + ((x + 1) % N), u = max(0, y - 1) * N + x, d = min(N - 1, y + 1) * N + x, far = (a: number, b: number) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), sx = far(l, r), sy = far(u, d), ok = (s: number) => s > 1e-4 && s < 0.6;
    const nx = ok(sx) ? -(H[r] - H[l]) / sx : 0, ny = ok(sy) ? -(H[u] - H[d]) / sy : 0, q = hypot(nx, ny, 1);
    nor[o * 3] = 127.5 + (127.5 * nx) / q; nor[o * 3 + 1] = 127.5 + (127.5 * ny) / q; nor[o * 3 + 2] = 127.5 + 127.5 / q;
  }
  const save = (name: string, data: Uint8Array, w: number, h: number, q: number, fmt = 'rgb24', to = w) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', `${w}x${h}`, '-i', '-', '-vf', `scale=${to}:-1:flags=area`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(q), `${OUT}toilet_${name}.webp`], { input: data, windowsHide: true, maxBuffer: 1e9 }); if (r.status) throw new Error(String(r.stderr)); };
  save('skin', Buffer.from(col), N, N, 90); save('skin_n', nor, N, N, 92); save('skin_r', Buffer.from(rou), N, N, 85, 'rgb24', 1024);
  save('eye', eye(1024), 1024, 1024, 92); save('hair', strands(512, 1024), 512, 1024, 90, 'rgba');
  console.log(((performance.now() - t0) / 1000).toFixed(1), 's');
} else {
  const { P, col, rou, H, hand } = workerData as { P: Float32Array; col: Uint8Array; rou: Uint8Array; H: Float32Array; hand: number };
  for (let y = hand; y < N; y += HANDS) for (let x = 0; x < N; x++) {
    const o = y * N + x, px = P[o * 3];
    if (px > 1e5) { const n = noise(x * 0.02, y * 0.05, 1); col.set(y > N * 0.95 ? [92 + 30 * n, 26 + 14 * n, 28 + 12 * n] : [150, 105, 90], o * 3); rou.set(y > N * 0.95 ? [26, 80, 0] : [120, 140, 0], o * 3); continue; }
    const p: P3 = [px, P[o * 3 + 1], P[o * 3 + 2]], s = skin(px + 0.16 * sin(p[1] * 0.23 + 0.6), p[1] + 0.022 * px * step(-9, 0, p[1]), p[2], normal(...p, 0.08));
    for (let k = 0; k < 3; k++) { col[o * 3 + k] = clamp(s.c[k], 0, 255); }
    rou.set([255 * clamp(s.ao * 1.05), 255 * s.r, 0], o * 3);
    H[o] = s.h;
  }
  parentPort!.postMessage('done');
}

function eye(n: number): Uint8Array {
  const out = new Uint8Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = (x + 0.5) / n - 0.5, b = 0.5 - (y + 0.5) / n, q = hypot(a, b) / 0.7, d = Math.PI * (q * 1.45) ** (1 / 0.75), t = atan2(b, a), iris = 0.405, pupil = 0.1, n1 = fbm(cos(t) * 3 + 9, sin(t) * 3, d * 2, 4);
    let c: P3 = [226 - 16 * d, 214 - 34 * d, 200 - 40 * d];
    const w = fbm(a * 14, b * 14, 4, 4), bend = t * 7 + (w - 0.5) * 7, v = ridge(bend * 0.8, d * 1.4 + 3, 7, 3), thin = ridge(bend * 2.1, d * 3.2, 17, 3), out2 = step(0.5, 1.35, d), red = clamp((v - 0.93) * 16) * (0.35 + 0.65 * out2) + 0.65 * clamp((thin - 0.92) * 14) * out2;
    c = c.map((k, i) => mix(k, [196, 92, 84][i], 0.42 * step(0.75, 1.5, d) * (0.5 + n1))) as P3;
    c = c.map((k, i) => mix(k, [158, 22, 24][i], clamp(red) * 0.85)) as P3;
    if (d < iris + 0.05) {
      const k = clamp((d - pupil) / (iris - pupil)), fib = ridge(cos(t) * 13, sin(t) * 13, d * 1.5, 3) ** 2, base = 0.55 + 0.75 * fib * (1 - 0.4 * k), I: P3 = [mix(138, 104, k) * base, mix(140, 134, k) * base, mix(116, 146, k) * base], limb = step(0.72, 1.0, k);
      const j = I.map((q2, i) => mix(q2, [26, 34, 42][i], limb * 0.85)) as P3, e = step(iris + 0.05, iris - 0.03, d);
      c = c.map((q2, i) => mix(q2, j[i], e)) as P3; const p = step(pupil + 0.018, pupil - 0.012, d + 0.01 * (n1 - 0.5)); c = c.map((q2) => q2 * (1 - p) + 3 * p) as P3;
    }
    for (let i = 0; i < 3; i++) out[(y * n + x) * 3 + i] = clamp(c[i], 0, 255);
  }
  return out;
}
function strands(w: number, h: number): Uint8Array {
  let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = new Uint8Array(w * h * 4), lane = w / 4;
  for (let i = 0; i < w * h; i++) out.set([150, 150, 150, 0], i * 4);
  for (let l = 0; l < 4; l++) for (let i = 0; i < 19 + l * 4; i++) {
    const from = rnd() ** 2 * 0.16, x0 = 0.1 + 0.8 * rnd(), x1 = 0.5 + (x0 - 0.5) * (0.3 + 0.9 * rnd()), a = 0.05 * rnd(), f = 1 + 2 * rnd(), ph = rnd() * 6, end = 0.55 + 0.45 * rnd(), tone = 60 + 195 * rnd() ** 1.4, wide = 0.8 + 1.1 * rnd();
    for (let y = Math.floor(from * h); y < h * end; y++) {
      const t = y / h, cx = (l + clamp(mix(x0, x1, t) + a * sin(f * t * 6 + ph) * t, 0.03, 0.97)) * lane, q = wide * (1 - 0.7 * (t / end) ** 3);
      for (let x = Math.floor(cx - q - 1); x <= cx + q + 1; x++) { const k = clamp(q + 0.5 - abs(x + 0.5 - cx)), o = (y * w + x) * 4; if (k * 255 > out[o + 3]) out.set([tone, tone, tone, k * 255], o); }
    }
  }
  return out;
}
