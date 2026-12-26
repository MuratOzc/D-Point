import type { Crater } from '../../core/types/state.ts';
import { smooth } from './grid.ts';
import type { Ledges } from './ledges.ts';
import { hash2 } from './noise.ts';
import type { TerrainRay } from './raycast.ts';

export class Craters {
  private readonly h: Float32Array;
  private readonly roadMap: Uint8Array;
  private readonly g: { n: number; cell: number; half: number };
  private readonly seed: number;
  private readonly banks: Ledges;
  private readonly rays: TerrainRay;
  private readonly intact = new Map<number, [height: number, scorch: number]>();
  constructor(h: Float32Array, roadMap: Uint8Array, g: { n: number; cell: number; half: number }, seed: number, banks: Ledges, rays: TerrainRay) {
    this.h = h;
    this.roadMap = roadMap;
    this.g = g;
    this.seed = seed;
    this.banks = banks;
    this.rays = rays;
  }
  dig(c: Crater) {
    const { n, cell, half } = this.g, { h } = this, R = c.radius * 1.7, m = this.roadMap;
    const i0 = Math.max(0, Math.ceil((c.x - R + half) / cell)), i1 = Math.min(n - 1, Math.floor((c.x + R + half) / cell));
    const j0 = Math.max(0, Math.ceil((c.z - R + half) / cell)), j1 = Math.min(n - 1, Math.floor((c.z + R + half) / cell));
    if (i0 > i1 || j0 > j1) return;
    const heap = c.depth < 0;
    if (heap) this.banks.bury(c.x, c.z, c.radius);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const q = Math.hypot(i * cell - half - c.x, j * cell - half - c.z) / c.radius, o = j * n + i;
        if (q > (heap ? 1 : 1.7)) continue;
        if (!this.intact.has(o)) this.intact.set(o, [h[o], m[o * 4 + 3]]);
        const wob = 0.82 + 0.36 * hash2(i, j, this.seed);
        if (heap) {
          h[o] -= c.depth * (1 - q * q) * wob;
          m[o * 4 + 3] = Math.max(m[o * 4 + 3], 200 * (1 - smooth(0.7, 1, q)));
          continue;
        }
        if (q < 1) h[o] -= c.depth * (1 - q * q) * wob;
        h[o] += c.depth * 0.24 * smooth(0.62, 1, q) * (1 - smooth(1, 1.7, q)) * wob;
        m[o * 4 + 3] = Math.max(m[o * 4 + 3], 255 * (1 - smooth(0.85, 1.7, q)));
      }
    }
    this.rays.refresh(i0, j0, i1, j1);
  }
  level() {
    if (!this.intact.size) return;
    const { n } = this.g;
    let i0 = n, j0 = n, i1 = 0, j1 = 0;
    for (const [o, [height, scorch]] of this.intact) {
      const i = o % n, j = (o - i) / n;
      this.h[o] = height;
      this.roadMap[o * 4 + 3] = scorch;
      i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
    this.intact.clear();
    this.banks.clean();
    this.rays.refresh(i0, j0, i1, j1);
  }
}
