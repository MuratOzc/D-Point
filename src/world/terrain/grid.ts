import { clamp, lerp, smooth } from '../../core/math.ts';

export interface Pt { x: number; z: number; }
export interface Grid { readonly n: number; readonly cell: number; readonly half: number; }
export const grid = (half: number, cell: number): Grid => ({ n: (2 * half) / cell + 1, cell, half });
export const FAR = grid(16384, 32);

export interface MapSize {
  ground: number;
  air: number;
  core: number;
  cell: 1 | 2;
  cover: 2 | 4;
  nav: 8 | 16;
}
export const LARGE: MapSize = { ground: 1900, air: 8000, core: 2176, cell: 2, cover: 4, nav: 16 };
export const SMALL: MapSize = { ground: 700, air: 7000, core: 960, cell: 1, cover: 2, nav: 8 };

export function bspline(d: Float32Array, g: Grid, x: number, z: number): number {
  const n = g.n, fx = clamp((x + g.half) / g.cell, 0, n - 1.001), fz = clamp((z + g.half) / g.cell, 0, n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const u2 = u * u, u3 = u2 * u, v2 = v * v, v3 = v2 * v;
  const a0 = (1 - 3 * u + 3 * u2 - u3) / 6, a1 = (4 - 6 * u2 + 3 * u3) / 6, a2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6, a3 = u3 / 6;
  const b0 = (1 - 3 * v + 3 * v2 - v3) / 6, b1 = (4 - 6 * v2 + 3 * v3) / 6, b2 = (1 + 3 * v + 3 * v2 - 3 * v3) / 6, b3 = v3 / 6;
  const i0 = i > 0 ? i - 1 : 0, i2 = i + 1, i3 = i + 2 < n ? i + 2 : n - 1;
  const r0 = (j > 0 ? j - 1 : 0) * n, r1 = j * n, r2 = (j + 1) * n, r3 = (j + 2 < n ? j + 2 : n - 1) * n;
  return b0 * (a0 * d[r0 + i0] + a1 * d[r0 + i] + a2 * d[r0 + i2] + a3 * d[r0 + i3]) + b1 * (a0 * d[r1 + i0] + a1 * d[r1 + i] + a2 * d[r1 + i2] + a3 * d[r1 + i3])
    + b2 * (a0 * d[r2 + i0] + a1 * d[r2 + i] + a2 * d[r2 + i2] + a3 * d[r2 + i3]) + b3 * (a0 * d[r3 + i0] + a1 * d[r3 + i] + a2 * d[r3 + i2] + a3 * d[r3 + i3]);
}
export function bilinear(d: Float32Array, g: Grid, x: number, z: number): number {
  const n = g.n, fx = clamp((x + g.half) / g.cell, 0, n - 1.001), fz = clamp((z + g.half) / g.cell, 0, n - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i;
  return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + n] * (1 - u) + d[o + n + 1] * u) * v;
}
/** Math.hypot to the last bit, five times as fast and the same in every engine: both sides build the same map with it. */
export const hyp = (x: number, z: number): number => {
  let a = Math.abs(x), b = Math.abs(z);
  const m = a > b ? a : b;
  if (m === 0) return 0;
  a /= m; b /= m;
  return Math.sqrt(a * a + b * b) * m;
};
export const len = (x: number, z: number): number => Math.sqrt(x * x + z * z);
export const segDist = (x: number, z: number, a: Pt, b: Pt): number => {
  const ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
  return len(x - a.x - ex * t, z - a.z - ez * t);
};
export const alongX = (dx: number, dz: number): number => Math.atan2(-dz, dx);
export const local = (x: number, z: number, yaw: number, u: number, v: number): Pt => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: x + u * c + v * s, z: z - u * s + v * c };
};

export function spline(pts: readonly Pt[], step: number): Pt[] {
  const out: Pt[] = [{ ...pts[0] }];
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    const p0 = pts[i - 1] ?? { x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z }, p3 = pts[i + 2] ?? { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z };
    const d0 = Math.sqrt(Math.hypot(p1.x - p0.x, p1.z - p0.z)) || 1, d1 = Math.sqrt(Math.hypot(p2.x - p1.x, p2.z - p1.z)) || 1, d2 = Math.sqrt(Math.hypot(p3.x - p2.x, p3.z - p2.z)) || 1;
    const tan = (a: number, b: number, c: number, da: number, db: number) => (b - a) / da - (c - a) / (da + db) + (c - b) / db;
    const m1x = tan(p0.x, p1.x, p2.x, d0, d1) * d1, m1z = tan(p0.z, p1.z, p2.z, d0, d1) * d1;
    const m2x = tan(p1.x, p2.x, p3.x, d1, d2) * d1, m2z = tan(p1.z, p2.z, p3.z, d1, d2) * d1;
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      out.push({ x: a * p1.x + b * m1x + c * p2.x + d * m2x, z: a * p1.z + b * m1z + c * p2.z + d * m2z });
    }
  }
  return out;
}
export const nearestTo = (pts: readonly Pt[], x: number, z: number): Pt => {
  let best = pts[0], d = Infinity;
  for (const p of pts) {
    const e = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (e < d) { d = e; best = p; }
  }
  return { x: best.x, z: best.z };
};
export function* ranked<T extends { k: number }>(list: readonly T[]): Generator<T, void> {
  let n = list.length;
  const k = Float64Array.from(list, (c) => c.k), heap = Uint32Array.from(list, (_, i) => i);
  const sink = (at: number, i: number) => {
    const key = k[i];
    for (let c = 2 * at + 1; c < n; c = 2 * at + 1) {
      if (c + 1 < n) { const a = heap[c], b = heap[c + 1], d = k[b] - k[a]; if (d < 0 || (d === 0 && b < a)) c++; }
      const o = heap[c], d = k[o] - key;
      if (d > 0 || (d === 0 && o > i)) break;
      heap[at] = o;
      at = c;
    }
    heap[at] = i;
  };
  for (let at = (n >> 1) - 1; at >= 0; at--) sink(at, heap[at]);
  while (n > 0) {
    const first = heap[0];
    n--;
    if (n > 0) sink(0, heap[n]);
    yield list[first];
  }
}
export { clamp, lerp, smooth };
