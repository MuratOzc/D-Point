import type { MapProp } from '../types.ts';
import { MATS } from './materials.ts';
import type { Building, Cell, Placed } from './types.ts';

export function drumOf({ form: f }: Cell): 'x' | 'y' | null {
  if (f.t !== 'block' || (f.look !== 'tank' && f.look !== 'pipe')) return null;
  const [w, h, d] = f.size;
  return w > d * 1.6 || (f.look === 'pipe' && w > h * 1.6) ? 'x' : 'y';
}
export function raiseBuildings(props: MapProp[], placed: readonly Placed[]): Building[] {
  return placed.map((p, index) => {
    const { cells } = p.shape, first = props.length, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    cells.forEach((q, k) => {
      const [x, y, z] = q.c;
      props.push({
        id: first + k, kind: MATS[q.mat].kind, x: p.x + x * c + z * s, y: p.y + y - q.h[1], z: p.z - x * s + z * c, yaw: p.yaw + q.yaw, scale: 1, half: [q.h[0], q.h[1], q.h[2]],
        crushT: q.crushT, hp: q.hp, solid: q.solid, variant: 0, part: { of: index, cell: k }, ...(q.slope ? { slope: q.slope } : {}), ...(drumOf(q) ? { drum: drumOf(q)! } : {}),
      });
    });
    return { ...p, index, first, count: cells.length, c, s };
  });
}
export const toLocal = (b: Building, x: number, z: number): [number, number] => { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; };
export const toWorld = (b: Building, x: number, z: number): [number, number] => [b.x + x * b.c + z * b.s, b.z - x * b.s + z * b.c];

const EDGE_M = 1.4;
export const floorKey = (x: number, z: number, cell: number): number => (Math.round(x / cell) + 8192) * 16384 + Math.round(z / cell) + 8192;
export function floorCells(buildings: readonly Building[], cell: number): Set<number> {
  const out = new Set<number>();
  for (const b of buildings) for (const g of b.shape.grounds) {
    const [cx, cz] = toWorld(b, g.x, g.z), w = g.w / 2 + EDGE_M, d = g.d / 2 + EDGE_M, r = Math.ceil(Math.hypot(w, d) / cell), i0 = Math.round(cx / cell), j0 = Math.round(cz / cell);
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
      const [x, z] = toLocal(b, i * cell, j * cell);
      if (Math.abs(x - g.x) < w && Math.abs(z - g.z) < d) out.add(floorKey(i * cell, j * cell, cell));
    }
  }
  return out;
}
