import { clamp } from '../../../core/math.ts';

function blur(src: Float32Array, n: number, r: number): Float32Array {
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n), w = 1 / (2 * r + 1), c = (i: number) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[j * n + c(i)];
    for (let i = 0; i < n; i++) { tmp[j * n + i] = s * w; s += src[j * n + c(i + r + 1)] - src[j * n + c(i - r)]; }
  }
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += tmp[c(j) * n + i];
    for (let j = 0; j < n; j++) { out[j * n + i] = s * w; s += tmp[c(j + r + 1) * n + i] - tmp[c(j - r) * n + i]; }
  }
  return out;
}
export const enc = (v: number) => Math.round(127.5 + 127.5 * Math.sign(v) * Math.sqrt(Math.abs(v)));

/** The heights alone make these; walls and craters come on top in `TerrainLight`. */
export interface Heights { n: number; cell: number; data: Float32Array; }
export interface Shade { open: Float32Array; core: Uint8Array; coarse: Uint8Array; }

function openness({ n, data }: Heights): Float32Array {
  const m = (n + 1) >> 1, half = new Float32Array(m * m), open = new Float32Array(m * m).fill(1);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) half[j * m + i] = data[j * 2 * n + i * 2];
  for (const [r, k] of [[2, 0.2], [7, 0.075], [24, 0.02]] as const) {
    const b = blur(half, m, r);
    for (let o = 0; o < m * m; o++) open[o] *= 1 - clamp((b[o] - half[o]) * k, -0.1, 0.42);
  }
  return open;
}
export function normals({ n, cell, data: h }: Heights, open: Float32Array, out: Uint8Array, i0: number, j0: number, i1: number, j1: number): void {
  const m = (n + 1) >> 1, inv = 1 / (2 * cell);
  for (let j = j0; j <= j1; j++) {
    const u = j > 0 ? -n : 0, d = j < n - 1 ? n : 0;
    for (let i = i0; i <= i1; i++) {
      const o = j * n + i, x = (h[i > 0 ? o - 1 : o] - h[i < n - 1 ? o + 1 : o]) * inv, z = (h[o + u] - h[o + d]) * inv, l = 1 / Math.sqrt(x * x + z * z + 1);
      out[o * 4] = enc(x * l);
      out[o * 4 + 1] = enc(z * l);
      out[o * 4 + 2] = clamp(open[(j >> 1) * m + (i >> 1)], 0, 1) * 235;
    }
  }
}
function farNormals({ n, cell, data: h }: Heights): Uint8Array {
  const out = new Uint8Array(n * n * 4), inv = 1 / (8 * cell), b = blur(h, n, 6);
  for (let j = 0; j < n; j++) {
    const u = (j > 0 ? j - 1 : j) * n, c = j * n, d = (j < n - 1 ? j + 1 : j) * n;
    for (let i = 0; i < n; i++) {
      const l = i > 0 ? i - 1 : i, r = i < n - 1 ? i + 1 : i, o = c + i;
      const x = (h[u + l] - h[u + r] + 2 * (h[c + l] - h[c + r]) + h[d + l] - h[d + r]) * inv, z = (h[u + l] - h[d + l] + 2 * (h[u + i] - h[d + i]) + h[u + r] - h[d + r]) * inv, k = 1 / Math.sqrt(x * x + z * z + 1);
      out[o * 4] = enc(x * k);
      out[o * 4 + 1] = enc(z * k);
      out[o * 4 + 2] = clamp(1 - (b[o] - h[o]) * 0.0035, 0.45, 1) * 235;
    }
  }
  return out;
}
export function shade(core: Heights, coarse: Heights): Shade {
  const open = openness(core), out = new Uint8Array(core.n * core.n * 4);
  normals(core, open, out, 0, 0, core.n - 1, core.n - 1);
  return { open, core: out, coarse: farNormals(coarse) };
}
