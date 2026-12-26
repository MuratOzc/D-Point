import type { V3 } from '../../src/core/types/ids.ts';
import { castSolid, type Solid } from '../../src/world/props/solid.ts';
import { boxOf, Caster, type Tris } from './meshes.ts';

export interface Fit { rays: number; ghost: number; missed: number; mean: number; bad: number; front: number; frontBad: number; }
const sorted = (l: number[]) => l.sort((a, b) => a - b), worst20 = (l: number[]) => sorted(l)[Math.floor(l.length * 0.95)] ?? 0, mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / Math.max(1, l.length);
export function compare(t: Tris, s: Solid, y0 = 0.5, y1 = 2.2, sides = 12): Fit {
  const c = new Caster(t), { lo, hi } = boxOf(t), mid: V3 = [(lo[0] + hi[0]) / 2, 0, (lo[2] + hi[2]) / 2], R = Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2 + 2, top = Math.min(hi[1], 12), off: number[] = [], push: number[] = [];
  let rays = 0, ghost = 0, missed = 0;
  for (let a = 0; a < sides; a++) {
    const g = ((a + 0.37) / sides) * Math.PI * 2, d: V3 = [Math.sin(g), 0, Math.cos(g)], w = (Math.abs(d[2]) * (hi[0] - lo[0]) + Math.abs(d[0]) * (hi[2] - lo[2])) / 2;
    const from = (u: number, y: number): V3 => [mid[0] + d[2] * u - d[0] * R, y, mid[2] - d[0] * u - d[2] * R];
    for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) for (const fall of [0, -0.12]) {
      const u = ((i + 0.5) / 7 - 1) * w, y = 0.08 + (top - 0.1) * ((j + 0.5) / 7), o = from(u, y - fall * R), m = c.cast(o, [d[0], fall, d[2]], 2 * R + 1), q = castSolid(s, ...o, d[0], fall, d[2], 2 * R + 1), low = (h: number): boolean => o[1] + fall * h < 0.05;
      const m1 = m >= 0 && !low(m), q1 = q >= 0 && !low(q);
      if (!m1 && !q1) continue;
      rays++;
      if (!m1) ghost++; else if (!q1) missed++; else off.push(Math.abs(m - q));
    }
    for (let i = 0; i <= 8; i++) {
      const u = (i / 4 - 1) * (w + 0.7);
      let m = Infinity, q = Infinity;
      for (let e = -8; e <= 8; e++) for (let j = 0; j < 8; j++) { const o = from(u + e / 8, y0 + ((y1 - y0) * j) / 7), x = c.cast(o, d, 2 * R), z = castSolid(s, ...o, ...d, 2 * R); if (x >= 0) m = Math.min(m, x); if (z >= 0) q = Math.min(q, z); }
      if (m < Infinity && q < Infinity) push.push(Math.abs(m - q)); else if (m !== q) push.push(1);
    }
  }
  return { rays, ghost: ghost / Math.max(1, rays), missed: missed / Math.max(1, rays), mean: mean(off), bad: worst20(off), front: mean(push), frontBad: worst20(push) };
}

export function sealed(t: Tris, s: Solid): number {
  const c = new Caster(t), { lo, hi } = boxOf(t), step = Math.max(0.1, Math.max(hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1]) / 48);
  let most = 0;
  for (const k of [0, 2] as const) {
    const w = k === 0 ? 2 : 0, d: V3 = k === 0 ? [1, 0, 0] : [0, 0, 1], far = hi[k] - lo[k] + 2, cols = Math.ceil((hi[w] - lo[w]) / step), row = new Float64Array(cols + 1);
    for (let y = lo[1] + step / 2; y < hi[1]; y += step) for (let i = 1, before = 0; i <= cols; i++) {
      const o: [number, number, number] = [0, y, 0];
      o[k] = lo[k] - 1; o[w] = lo[w] + (i - 0.5) * step;
      const old = row[i]!;
      row[i] = castSolid(s, ...o, ...d, far) >= 0 && c.cast(o, d, far) < 0 ? 1 + Math.min(before, old, row[i - 1]!) : 0;
      before = old;
      most = Math.max(most, row[i]!);
    }
  }
  return most * step;
}
