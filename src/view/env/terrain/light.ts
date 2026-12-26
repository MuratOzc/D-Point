import { clamp } from '../../../core/math.ts';
import type { GameMap } from '../../../world/map.ts';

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
const enc = (v: number) => Math.round(127.5 + 127.5 * Math.sign(v) * Math.sqrt(Math.abs(v)));

const SHEER = 0.9;

export class TerrainLight {
  readonly core: Uint8Array;
  readonly coarse: Uint8Array;
  private readonly map: GameMap;
  private readonly m: number;
  private readonly open: Float32Array;
  private readonly walled: Uint32Array;
  constructor(map: GameMap) {
    this.map = map;
    const { n, data } = map.core, m = (this.m = (n + 1) >> 1), half = new Float32Array(m * m);
    this.core = new Uint8Array(n * n * 4);
    this.coarse = new Uint8Array(map.coarse.n * map.coarse.n * 4);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) half[j * m + i] = data[j * 2 * n + i * 2];
    const open = (this.open = new Float32Array(m * m).fill(1));
    for (const [r, k] of [[2, 0.2], [7, 0.075], [24, 0.02]] as const) {
      const b = blur(half, m, r);
      for (let o = 0; o < m * m; o++) open[o] *= 1 - clamp((b[o] - half[o]) * k, -0.1, 0.42);
    }
    this.walled = this.atWalls();
    this.normals(0, 0, n - 1, n - 1);
    this.farNormals();
  }
  normals(i0: number, j0: number, i1: number, j1: number) {
    const { n, cell, data: h } = this.map.core, out = this.core, inv = 1 / (2 * cell);
    for (let j = j0; j <= j1; j++) {
      const u = j > 0 ? -n : 0, d = j < n - 1 ? n : 0;
      for (let i = i0; i <= i1; i++) {
        const o = j * n + i, x = (h[i > 0 ? o - 1 : o] - h[i < n - 1 ? o + 1 : o]) * inv, z = (h[o + u] - h[o + d]) * inv, l = 1 / Math.sqrt(x * x + z * z + 1);
        out[o * 4] = enc(x * l);
        out[o * 4 + 1] = enc(z * l);
        out[o * 4 + 2] = clamp(this.open[(j >> 1) * this.m + (i >> 1)], 0, 1) * 235;
      }
    }
    this.level(i0, j0, i1, j1);
  }
  private atWalls(): Uint32Array {
    const { n, cell, half } = this.map.core, set = new Set<number>();
    for (const l of this.map.ledges) {
      const at = (v: number) => Math.round((v + half) / cell);
      for (let u = -l.half; u <= l.half; u += cell / 2) for (let w = -l.depth - cell; w <= cell * 1.5; w += cell / 2) {
        const i = at(l.prop.x + u * l.cos + w * l.sin), j = at(l.prop.z - u * l.sin + w * l.cos);
        if (i > 0 && j > 0 && i < n - 1 && j < n - 1) set.add(j * n + i);
      }
    }
    return Uint32Array.from(set).sort();
  }
  private level(i0: number, j0: number, i1: number, j1: number) {
    const { n, cell, half } = this.map.core, { map, core: out, walled } = this, H = (i: number, j: number) => map.height(i * cell - half, j * cell - half);
    let k = 0, end = walled.length;
    while (k < end) { const m = (k + end) >> 1; if (walled[m] < j0 * n) k = m + 1; else end = m; }
    for (; k < walled.length && walled[k] < (j1 + 1) * n; k++) {
      const o = walled[k], i = o % n, j = (o - i) / n;
      if (i < i0 || i > i1) continue;
      const y = H(i, j), near = (v: number) => (Math.abs(v - y) > SHEER ? y : v), x = (near(H(i - 1, j)) - near(H(i + 1, j))) / (2 * cell), z = (near(H(i, j - 1)) - near(H(i, j + 1))) / (2 * cell), l = 1 / Math.sqrt(x * x + z * z + 1);
      out[o * 4] = enc(x * l);
      out[o * 4 + 1] = enc(z * l);
    }
  }
  private farNormals() {
    const { n, cell, data: h } = this.map.coarse, out = this.coarse, inv = 1 / (8 * cell), b = blur(h, n, 6);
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
  }
}
