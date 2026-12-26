import type { V3 } from '../../../core/types/ids.ts';
import type { BuildingShape, Cell } from '../../../world/structures/types.ts';
import { WALL_LOOK, stoneOf, type Stone } from './surfaces.ts';
import { dice } from './torn.ts';

export const DROP = 2.5, SLOPE = 1.2;
export function spill(shape: BuildingShape, cell: Cell): { x: number; z: number; r: number; h: number; stone: Stone | null } | null {
  if (cell.part !== 'wall' || cell.form.t !== 'panel' || cell.massT < 0.4) return null;
  const w = shape.walls[cell.form.wall], y0 = cell.c[1] - cell.h[1], low = y0 < 0.05, look = WALL_LOOK[low ? w.look : w.upper], side = low ? 0.15 : 0.8;
  if (w.inner || w.levels[0] > 0.05 || (!low && y0 > w.levels[1] + 0.1)) return null;
  return { x: cell.c[0] + w.n[0] * side, z: cell.c[2] + w.n[1] * side, r: Math.min(1.7, cell.h[0] + 0.55), h: Math.min(0.5, 0.14 + cell.massT * 0.06) * (low ? 1 : 0.7), stone: stoneOf(look.core.layer) };
}

export type Spill = NonNullable<ReturnType<typeof spill>>;
export interface Mound { foot: V3[]; a: V3[]; b: V3[]; top: V3; }
export const SIDES = 9;
export function mound({ x, z, r, h }: Spill, id: number): Mound {
  const ring = (e: number, y: number, j: number): V3[] => Array.from({ length: SIDES }, (_, i) => { const g = (i / SIDES) * Math.PI * 2, f = r * e * (0.75 + 0.5 * dice(id, i, j)()); return [x + Math.cos(g) * f, y * (0.7 + 0.6 * dice(id, i, j + 9)()), z + Math.sin(g) * f]; }), a = ring(1.15, -0.1, 0);
  return { a, b: ring(0.6, h * 0.6, 1), foot: a.map(([px, py, pz]) => { const k = 1 + DROP / SLOPE / Math.hypot(px - x, pz - z); return [x + (px - x) * k, py - DROP, z + (pz - z) * k]; }), top: [x, h, z] };
}
export function surface({ foot, a, b, top }: Mound, x: number, z: number): number {
  const g = Math.atan2(z - top[2], x - top[0]), i = Math.floor(((g / (Math.PI * 2) + 1) % 1) * SIDES) % SIDES, j = (i + 1) % SIDES;
  let y = -Infinity;
  for (const [p, q, s] of [[b[i], b[j], top], [a[i], a[j], b[j]], [a[i], b[j], b[i]], [foot[i], foot[j], a[j]], [foot[i], a[j], a[i]]] as const) {
    const d = (q[2] - s[2]) * (p[0] - s[0]) + (s[0] - q[0]) * (p[2] - s[2]), u = ((q[2] - s[2]) * (x - s[0]) + (s[0] - q[0]) * (z - s[2])) / d, v = ((s[2] - p[2]) * (x - s[0]) + (p[0] - s[0]) * (z - s[2])) / d;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) y = Math.max(y, u * p[1] + v * q[1] + (1 - u - v) * s[1]);
  }
  return y;
}
