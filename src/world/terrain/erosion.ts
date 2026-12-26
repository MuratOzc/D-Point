import type { Rng } from '../../core/math.ts';
import { hyp } from './grid.ts';

export function erode(h: Float32Array, n: number, cell: number, drops: number, rng: Rng, mask: (i: number, j: number) => number, strength: number): void {
  const inv = 1 / cell;
  for (let k = 0; k < drops; k++) {
    let x = 2 + rng.next() * (n - 5), z = 2 + rng.next() * (n - 5), dx = 0, dz = 0, speed = 1, water = 1, sed = 0;
    const m = mask(x | 0, z | 0) * strength;
    if (m <= 0) continue;
    for (let s = 0; s < 34; s++) {
      const i = x | 0, j = z | 0, u = x - i, v = z - j, o = j * n + i;
      const a = h[o], b = h[o + 1], c = h[o + n], d = h[o + n + 1];
      const gx = ((b - a) * (1 - v) + (d - c) * v) * inv, gz = ((c - a) * (1 - u) + (d - b) * u) * inv;
      dx = dx * 0.35 - gx * 0.65;
      dz = dz * 0.35 - gz * 0.65;
      const l = hyp(dx, dz);
      if (l < 1e-5) break;
      dx /= l;
      dz /= l;
      const nx = x + dx, nz = z + dz;
      if (nx < 2 || nz < 2 || nx > n - 3 || nz > n - 3) break;
      const here = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
      const i2 = nx | 0, j2 = nz | 0, u2 = nx - i2, v2 = nz - j2, o2 = j2 * n + i2;
      const next = h[o2] * (1 - u2) * (1 - v2) + h[o2 + 1] * u2 * (1 - v2) + h[o2 + n] * (1 - u2) * v2 + h[o2 + n + 1] * u2 * v2;
      const dh = next - here, cap = Math.max(-dh * inv, 0.015) * speed * water * 5 * cell * 0.12;
      let q: number;
      if (dh > 0 || sed > cap) {
        q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.28;
        sed -= q;
      } else {
        q = -Math.min((cap - sed) * 0.32, -dh);
        sed -= q;
      }
      q *= m;
      h[o] = a + q * (1 - u) * (1 - v);
      h[o + 1] = b + q * u * (1 - v);
      h[o + n] = c + q * (1 - u) * v;
      h[o + n + 1] = d + q * u * v;
      speed = Math.sqrt(Math.max(0, speed * speed - dh * inv * 3.2));
      if (speed > 3) speed = 3;
      water *= 0.965;
      x = nx;
      z = nz;
    }
  }
}
export function slump(h: Float32Array, n: number, cell: number, talus: number, passes: number): void {
  const lim = talus * cell;
  for (let p = 0; p < passes; p++) {
    for (let j = 1; j < n - 1; j++) {
      for (let i = 1; i < n - 1; i++) {
        const o = j * n + i, a = h[o];
        let low = o, m = 0;
        const w = a - h[o - 1], e = a - h[o + 1], u = a - h[o - n], d = a - h[o + n];
        if (w > m) { m = w; low = o - 1; }
        if (e > m) { m = e; low = o + 1; }
        if (u > m) { m = u; low = o - n; }
        if (d > m) { m = d; low = o + n; }
        if (m > lim) { const t = (m - lim) * 0.35; h[o] = a - t; h[low] += t; }
      }
    }
  }
}
