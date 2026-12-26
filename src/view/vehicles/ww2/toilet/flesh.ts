export type P3 = [number, number, number];
export const EYE: P3 = [3.2, 0, 6.5], EYE_R = 1.22, LID_R = 1.4, MOUTH = 4.5, HINGE: P3 = [0, -2.6, 0.4], LOW = -31;
const { abs, sqrt, exp, hypot, min, max, sin, cos, sign } = Math;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x), step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t, bell = (x: number, w: number) => exp(-((x / w) ** 2));
const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => { const k = hypot(x / a, y / b, z / c), q = hypot(x / (a * a), y / (b * b), z / (c * c)); return q < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / q; };
function cone(x: number, y: number, z: number, a: P3, b: P3, r: number, q = r): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(px - dx * t, py - dy * t, pz - dz * t) - mix(r, q, t);
}
export function along(x: number, y: number, pts: readonly (readonly [number, number])[]): [d: number, t: number, side: number] {
  let best = 1e9, at = 0, side = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], bx = pts[i + 1][0] - ax, by = pts[i + 1][1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by), 0, 1), d = hypot(x - ax - bx * t, y - ay - by * t);
    if (d < best) { best = d; at = (i + t) / (pts.length - 1); side = sign(bx * (y - ay) - by * (x - ax)); }
  }
  return [best, at, side];
}
const curve = (pts: readonly (readonly [number, number])[], n = 14): [number, number][] => Array.from({ length: n + 1 }, (_, k) => {
  const s = (k / n) * (pts.length - 1), i = min(Math.floor(s), pts.length - 2), f = s - i, q = (j: number) => pts[clamp(j, 0, pts.length - 1)];
  const of = (c: 0 | 1) => { const [a, b, d, e] = [q(i - 1)[c], q(i)[c], q(i + 1)[c], q(i + 2)[c]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); };
  return [of(0), of(1)];
});
const FOLD: P3[] = [[1.9, -3.5, 9.0], [3.2, -4.25, 8.35], [4.5, -5.05, 7.2], [5.35, -6.4, 5.9], [5.35, -8.0, 4.9], [4.6, -9.6, 5.0]];
export function foldAt(ax: number, y: number, z: number): [d: number, t: number] {
  let best = 1e9, at = 0;
  for (let i = 0; i + 1 < FOLD.length; i++) {
    const a = FOLD[i], b = FOLD[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((ax - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), d = hypot(ax - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
    if (d < best) { best = d; at = (i + t) / (FOLD.length - 1); }
  }
  return [best, at];
}
export const BAG = curve([[1.55, -0.95], [2.5, -1.75], [3.7, -1.95], [5.0, -1.35]]), CHEEK = curve([[1.9, -2.2], [3.2, -3.1], [4.6, -3.4], [5.9, -2.9]]);

export const lipLine = (x: number) => { const t = abs(x) / MOUTH; return -7.55 + 2.15 * t ** 2.1 + 0.07 * x; };
export const gape = (x: number) => { const t = min(1, abs(x) / (MOUTH * 0.95)); return 0.98 * (1 - t ** 2.6) ** 0.75; };
const lidUp = (u: number) => 0.92 * (1 - min(1, abs((u + 0.12) / 1.66)) ** 2.3), lidLow = (u: number) => -0.72 * (1 - min(1, abs((u - 0.1) / 1.66)) ** 2.2);
export const slit = (ax: number, y: number) => { const u = ax - EYE[0], tilt = y - 0.06 * u; return max(tilt - lidUp(u), lidLow(u) - tilt, abs(u) - 1.62) * 0.8; };

const EAR: P3 = [7.05, -1.1, -0.7];
export function earAt(ax: number, y: number, z: number): P3 {
  const X = ax - EAR[0], Y = y - EAR[1], Z = z - EAR[2], c = cos(0.42), s = sin(0.42), a = Z * c + X * s, o = X * c - Z * s, k = 0.17;
  return [a * cos(k) - Y * sin(k), Y * cos(k) + a * sin(k), o];
}
function ear(ax: number, y: number, z: number): number {
  const [a, b, o] = earAt(ax, y, z), wide = 1.75 + 0.18 * b * (b > 0 ? 0.5 : 0.75), q = hypot(a / wide, b / 3.15), r = hypot(a, b);
  let d = ell(a, b, o - 0.05, wide, 3.1, 0.42);
  d = smax(d, -ell(a - 0.25, b + 0.35, o - 0.75, 1.02, 1.3, 0.75), 0.2);
  const rim = hypot(((q - 0.93) * r) / max(q, 0.2), o - 0.42) - 0.26 * step(-2.4, -0.6, b + 0.7 * step(0.2, 1.4, a) * -1.6), anti = hypot(((q - 0.6) * r) / max(q, 0.2), o - 0.3) - 0.2 * step(1.1, 0.1, a) * step(-2.2, -1.2, b);
  d = smin(d, max(rim, -0.5), 0.22);
  if (a < 1.2) d = smin(d, anti, 0.28);
  d = smin(d, hypot(a - 1.28, (b + 0.55) * 0.75, o - 0.35) - 0.36, 0.3);
  return smin(d, ell(a - 0.35, b + 2.75, o - 0.12, 0.82, 0.8, 0.34), 0.5);
}

export function bare(x: number, y: number, z: number): number {
  const ax = abs(x);
  let d = ell(x, y - 3.5, z + 1.0, 7.45, 8.1, 9.5);
  d = smin(d, ell(x, y - 4.3, z - 1.9, 6.2, 5.2, 6.7), 2);
  if (y > -16) {
    d = smin(d, ell(x, y + 4.6, z - 3.0, 5.0, 6.0, 5.6), 1.8);
    d = smin(d, ell(x, y + 6.9, z - 4.4, 4.3, 4.0, 4.75), 1.6);
    d = smin(d, ell(ax - 3.7, y + 4.2, z - 4.5, 2.5, 2.7, 3.0), 1.8);
    d = smin(d, cone(ax, y, z, [5.7, -2.2, 0.7], [5.15, -7.2, 1.3], 1.05, 1.2), 1.6);
    d = smin(d, cone(hypot(x, 0.7), y, z, [5.15, -7.2, 1.3], [1.5, -10.5, 6.6], 1.2, 1.2), 2.2);
    d = smin(d, ell(ax - 4.8, y + 5.2, z - 2.8, 1.45, 3.0, 2.2), 2);
    d = smin(d, ell(x, y + 10.4, z - 7.3, 1.7, 1.35, 1.65), 1.6);
    d = smin(d, ell(ax - 4.5, y + 2.4, z - 5.6, 1.8, 1.15, 1.75), 2);
    d = smin(d, cone(ax, y, z, [5.4, -2.0, 4.6], [6.5, -1.5, 0.6], 0.62, 0.5), 1.9);
    d = smin(d, ell(ax - 4.1, y + 3.45, z - 6.7, 1.5, 1.15, 1.35), 1.5);
    d = smax(d, -ell(ax - 7.0, y + 5.4, z - 5.4, 1.6, 2.3, 1.9), 2.4);
    d = smax(d, -ell(ax - 7.9, y - 2.6, z - 4.2, 1.1, 2.4, 2.4), 2.4);
  }
  if (z > 2 && y > -13) {
    d = smin(d, min(cone(hypot(x, 0.6), y, z, [0.7, 1.55, 8.1], [3.3, 2.25, 7.6], 0.5, 0.52), cone(ax, y, z, [3.3, 2.25, 7.6], [5.3, 1.2, 5.6], 0.52, 0.4)), 1.7);
    d = smax(d, -ell(ax - 3.3, y - 0.05, z - 9.2, 2.45, 1.55, 2.05), 1.1);
    const face = step(2.5, 5, z);
    if (y < 0 && y > -12) {
      const [f, ft] = foldAt(ax, y, z);
      d += 0.42 * sin(Math.PI * ft) ** 1.4 * bell(f, 0.62);
      const [b, bt] = along(ax, y, BAG), bs = sin(Math.PI * clamp(bt, 0, 1)) ** 0.7;
      d += face * bs * (0.12 * bell(b, 0.2) - 0.14 * bell(b - 0.5, 0.4) * step(-2.1, -1.5, y));
      const [c, ct] = along(ax, y, CHEEK);
      d += face * 0.1 * sin(Math.PI * ct) * bell(c, 0.35);
      d += face * 0.16 * bell(ax, 0.32) * step(-6.4, -5.7, y) * step(-4.6, -5.3, y) - face * 0.12 * bell(ax - 0.55, 0.26) * step(-6.6, -5.7, y) * step(-4.6, -5.3, y);
      const m = y - lipLine(x), g = gape(x), t = min(1, ax / MOUTH), body = (1 - t ** 3.5) ** 0.6;
      const up = m - g, low = -m - g;
      d -= face * body * (up > -0.6 ? 0.5 * step(0.62 - 0.12 * bell(ax, 0.4) + 0.1 * bell(ax - 0.7, 0.5), 0.3, up) * step(-0.5, 0.15, up + 0.2) : 0);
      d -= face * body * (low > -0.6 ? 0.6 * step(0.9, 0.35, low) * step(-0.5, 0.2, low + 0.2) : 0);
      d += face * 0.3 * bell(low - 1.35, 0.42) * bell(x, 2.6);
      d += face * 0.25 * bell(hypot(ax - MOUTH - 0.12, y - lipLine(x)), 0.32);
    }
    d = smin(d, cone(x, y, z, [0, 1.4, 7.0], [0, -3.4, 7.9], 1.15, 1.75), 1.1);
    d = smin(d, cone(x, y, z, [0, 1.0, 7.95], [0, -2.0, 9.5], 0.72, 0.7), 1.5);
    d = smin(d, cone(x, y, z, [0.05, -1.5, 9.35], [0.05, -3.7, 10.3], 0.74, 0.92), 1.1);
    d = smin(d, hypot(ax - 0.36, y + 3.95, z - 10.65) - 0.7, 0.5);
    d = smin(d, ell(ax - 1.3, y + 4.3, z - 9.45, 0.62, 0.8, 1.1), 0.75);
    d = smin(d, cone(x, y, z, [0, -4.45, 10.4], [0, -5.0, 9.0], 0.36, 0.5), 0.5);
    d += 0.16 * bell(hypot(ax - 2.0, (y + 3.85) * 0.8), 0.24) * step(8, 9, z);
  }
  if (y < 5 && z < 6 && y > -8) d = smin(d, ear(ax, y, z), 0.45);
  if (y < 8) {
    const k = clamp((-y - 8) / 22, 0, 1), rx = 5.3 - 0.1 * k * k - 0.5 * bell(k - 0.35, 0.3), cz = -1.5 + 0.7 * k;
    let n = max((hypot(x / rx, (z - cz) / (rx * 1.02)) - 1) * rx, y - 1);
    n = smin(n, cone(x, y, z, [0, -9.8, 5.6], [0, -14.5, 2.2], 1.6, 2.2), 2);
    n = smin(n, cone(ax, y, z, [5.4, -4.6, -2.4], [1.6, -29.5, 3.9], 1.05, 0.95), 1.5);
    n = smin(n, cone(ax, y, z, [4.0, -4, -4.6], [3.7, -31, -2.8], 1.7, 1.3), 3);
    n = smin(n, cone(x, y, z, [0, -15, 3.1], [0, -31, 2.8], 1.25, 1.3), 0.9);
    n = smin(n, ell(x, y + 17.8, z - 4.3, 0.95, 1.5, 1.3), 1.4);
    n = smin(n, cone(x, y, z, [0, -17.3, 5.2], [0, -18.6, 5.35], 0.3, 0.22), 0.7);
    for (const [a, b, r] of TENDONS) n = smin(n, cone(ax, y, z, a, b, r, r * 0.8), 1.7);
    d = smin(d, n, 1.7);
  }
  return d;
}
const TENDONS: [P3, P3, number][] = [[[2.4, -11.4, 4.5], [2.9, -30, 3.6], 0.42], [[4.5, -9.6, 1.8], [4.5, -31, 1.5], 0.3]];

export function flesh(px: number, py: number, pz: number): number {
  const x = px + 0.16 * sin(py * 0.23 + 0.6), y = py + 0.022 * px * step(-9, 0, py), z = pz, ax = abs(x);
  let d = bare(x, y, z);
  if (z < (y < -3 ? -2.5 : 3) || y < -13 || y > 4) return y < LOW + 1 ? smax(d, LOW - y, 0.6) : d;
  const ex = ax - EYE[0], er = hypot(ex, y, z - EYE[2]);
  if (er < 4) {
    const s = slit(ax, y);
    d = smin(d, smax(er - LID_R, -s, 0.1), 0.5);
    const crease = y - 0.06 * ex - lidUp(ex) - 0.36;
    d += 0.13 * bell(crease, 0.13) * step(1.75, 1.2, abs(ex)) * step(6.5, 7, z);
    d = smax(d, -max(s, EYE[2] - 0.3 - z), 0.12);
    d = max(d, EYE_R + 0.015 - er);
  }
  if (y < -3 && y > -6) d = smax(d, -ell(ax - 0.72, y + 5.0, z - 9.95, 0.36, 0.62, 0.66), 0.16);
  if (y < -4) {
    const inside = bare(x, y + 0, z), open = max(abs(y - lipLine(x)) - gape(x), ax - MOUTH) * 0.85, hole = min(max(ell(x, y + 6.9, z - 3.9, 4.5, 3.1, 4.6), inside + 0.85), max(open, -inside - 3.4));
    d = smax(d, -hole, 0.95);
  }
  return d;
}
export function normal(x: number, y: number, z: number, e = 0.03): P3 {
  const a = flesh(x + e, y - e, z - e), b = flesh(x - e, y - e, z + e), c = flesh(x - e, y + e, z - e), d = flesh(x + e, y + e, z + e), nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

export function jawPull(x: number, y: number, z: number): number {
  const ax = abs(x), corner = 6.6, back = clamp((corner - z) / (corner - 0.4), 0, 1), beyond = max(back, clamp((ax - 1.6) / 4.8, 0, 1) ** 1.6), line = mix(lipLine(clamp(x, -MOUTH, MOUTH)), -2.6, back ** 1.2), wide = 0.45 + 3.6 * beyond;
  return step(-wide, wide, line - y) * step(-4.5, 1.5, z) * step(-27, -11, y);
}
export function lidPull(x: number, y: number, z: number): number {
  const ax = abs(x), ex = ax - EYE[0], r = hypot(ex, y, z - EYE[2]);
  if (z < EYE[2] || y < -0.2 || r > 2 || r < EYE_R + 0.005 || abs(ex) > 1.7) return 0;
  const over = y - 0.06 * ex - lidUp(ex);
  return step(0.5, -0.02, over) * step(1.75, 1.35, r);
}
export const neckHold = (y: number) => step(-28, -10.5, y);

const TURN = Math.PI * 2, DOWN = Math.asinh(LOW / 5.2) - 0.25;
export function onMap(x: number, y: number, z: number): [u: number, v: number] {
  const cz = 0.6, a = Math.atan2(x, z - cz), q = (y + 5) / max(y < -28 ? 4.4 : 0.02, hypot(x, z - cz)), v = q > 0 ? Math.atan(q) : Math.asinh(q);
  return [0.5 + (a + 0.5 * sin(a)) / TURN, clamp((v - DOWN) / (Math.PI / 2 - DOWN), 0, 1)];
}

export const within = (x: number, y: number, z: number): boolean => z > -2.6 && y > -13 && y < 2 && bare(x + 0.16 * sin(y * 0.23 + 0.6), y + 0.022 * x * step(-9, 0, y), z) < -0.62 && !(y < -3.6 && y > -6.2 && hypot(abs(x) - 0.72, z - 9.6) < 1.1);

function hash(x: number, y: number, z: number): number { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  return mix(mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
export const fbm = (x: number, y: number, z: number, n = 4) => { let s = 0, a = 0.5, f = 1, all = 0; for (let i = 0; i < n; i++) { s += a * noise(x * f + i * 7.3, y * f, z * f - i * 3.1); all += a; a *= 0.5; f *= 2.03; } return s / all; };
export function cells(x: number, y: number, z: number): [near: number, next: number, id: number] {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = 9, b = 9, id = 0;
  for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) for (let r = k - 1; r <= k + 1; r++) {
    const h = hash(p, q, r), d = hypot(p + h - x, q + hash(q, r, p + 5) - y, r + hash(r, p + 9, q) - z);
    if (d < a) { b = a; a = d; id = h; } else if (d < b) b = d;
  }
  return [a, b, id];
}
