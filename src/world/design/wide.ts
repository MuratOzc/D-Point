import { clamp, grid, len, spline, type Grid, type Pt } from '../terrain/grid.ts';
import type { Farm } from '../terrain/farm.ts';
import type { Terrain } from '../terrain/relief.ts';
import type { Ground } from '../terrain/ground.ts';

export const WIDE = grid(8192, 16);
export const WIDE_STEP = 0.5, HOUSE = 8;

// Every road runs from edge to edge: the side of all roads together flips only on a road, and a loose end would draw a false line.
export class Way {
  private readonly along: 'x' | 'z';
  private readonly t = new Float64Array(Math.ceil((2 * (WIDE.half + 64)) / 8) + 2);
  constructor(along: 'x' | 'z', pts: readonly (readonly [along: number, across: number])[]) {
    this.along = along;
    const line = spline(pts.map(([x, z]): Pt => ({ x, z })), 8);
    for (let i = 0, k = 0; i < this.t.length; i++) {
      const v = i * 8 - WIDE.half - 64;
      while (k < line.length - 2 && v > line[k + 1].x) k++;
      const a = line[k], b = line[k + 1], u = clamp((v - a.x) / Math.max(1e-6, b.x - a.x), 0, 1);
      this.t[i] = a.z + (b.z - a.z) * u;
    }
  }
  at(v: number): number {
    const f = clamp((v + WIDE.half + 64) / 8, 0, this.t.length - 1.001), i = f | 0;
    return this.t[i] + (this.t[i + 1] - this.t[i]) * (f - i);
  }
  off(x: number, z: number): number {
    const [v, w] = this.along === 'x' ? [x, z] : [z, x], s = (this.at(v + 16) - this.at(v - 16)) / 32;
    return (w - this.at(v)) / len(1, s);
  }
}
export interface WideDesign {
  main: readonly Way[];
  lanes: readonly Way[];
  river: boolean;
  farm?: Farm;
  use(x: number, z: number, y: number, slope: number, wood: number): number;
  houses?(put: (x: number, z: number, yaw: number, w: number, d: number, h: number, kind: number) => void, t: Terrain): void;
}
export interface Wide { data: Uint8Array; houses: Float32Array; farm: Float32Array; }
export const NO_WIDE: Wide = { data: new Uint8Array(0), houses: new Float32Array(0), farm: new Float32Array(0) };

const signed = (ways: readonly Way[], x: number, z: number) => {
  let d = 1e6, side = 1;
  for (const w of ways) { const o = w.off(x, z); if (o < 0) side = -side; d = Math.min(d, Math.abs(o)); }
  return side * d;
};
const byte = (d: number) => clamp(Math.round(128 + d / WIDE_STEP), 0, 255);

export function layWide(W: WideDesign | undefined, t: Terrain, ground: Ground, shore: ((x: number, z: number) => number) | undefined): Wide {
  if (!W) return NO_WIDE;
  const { n, cell, half }: Grid = WIDE, data = new Uint8Array(n * n * 4), inner = t.g.half - 200, houses: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cell - half, z = j * cell - half, o = (j * n + i) * 4, inside = Math.max(Math.abs(x), Math.abs(z)) < inner;
    data[o] = W.river && shore ? byte(shore(x, z)) : 255;
    data[o + 1] = byte(signed(W.main, x, z));
    data[o + 2] = byte(signed(W.lanes, x, z));
    if (inside) continue;
    const y = t.height(x, z), slope = Math.hypot(t.height(x + 12, z) - y, t.height(x, z + 12) - y) / 12;
    data[o + 3] = Math.round(clamp(W.use(x, z, y, slope, Math.max(Math.abs(x), Math.abs(z)) < t.g.half ? ground.woodAt(x, z) : ground.woodFar(x, z, y, slope)), 0, 1) * 15) * 17;
  }
  W.houses?.((x, z, yaw, w, d, h, kind) => {
    const y = Math.min(t.height(x, z), t.height(x + w / 2, z), t.height(x - w / 2, z), t.height(x, z + w / 2), t.height(x, z - w / 2));
    if (Math.max(Math.abs(x), Math.abs(z)) > t.g.half + 20 && y > t.water + 1.5 && (!shore || shore(x, z) > 14) && (Math.max(Math.abs(x), Math.abs(z)) < t.g.half ? 0 : ground.woodFar(x, z, y, 0)) < 0.25) houses.push(x, y, z, yaw, w, d, h, kind);
  }, t);
  return { data, houses: new Float32Array(houses), farm: W.farm?.table ?? new Float32Array(0) };
}
