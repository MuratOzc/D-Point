import { clamp } from '../../core/math.ts';
import { MATS } from './materials.ts';
import type { BuildingShape, Cell } from './types.ts';

export interface Loose {
  cell: number;
  way: readonly [x: number, z: number] | null;
  arm: number;
}

const TOUCH_M = 0.2, SLACK_M = TOUCH_M / 2 + 1e-6, FOOT_M = 0.4, GRAIN_M = 0.6;
interface Web { next: readonly number[][]; foot: Uint8Array; }
const webs = new WeakMap<BuildingShape, Web>();
function grains({ c, h, yaw, slope }: Cell): Float64Array {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), [a, b, d] = h.map((v) => Math.min(6, Math.max(1, Math.ceil(v / GRAIN_M)))) as [number, number, number], out = new Float64Array(3 * (2 * a + 1) * (2 * b + 1) * (2 * d + 1));
  let n = 0;
  for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) for (let k = -d; k <= d; k++) { const x = (i / a) * h[0], z = (k / d) * h[2]; out[n++] = c[0] + x * cs + z * sn; out[n++] = c[1] + (j / b) * h[1] + slope * z; out[n++] = c[2] - x * sn + z * cs; }
  return out;
}
export const near = ({ c, h, yaw, slope }: Pick<Cell, 'c' | 'h' | 'yaw' | 'slope'>, points: ArrayLike<number>): boolean => {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (let i = 0; i < points.length; i += 3) {
    const dx = points[i] - c[0], dz = points[i + 2] - c[2], u = Math.abs(dx * cs - dz * sn) - h[0], v = dx * sn + dz * cs, w = Math.abs(v) - h[2];
    if (u >= TOUCH_M || w >= TOUCH_M) continue;
    const y = Math.abs(points[i + 1] - c[1] - slope * Math.min(h[2], Math.max(-h[2], v))) - h[1];
    if (y < TOUCH_M && Math.hypot(Math.max(0, u), Math.max(0, y), Math.max(0, w)) < TOUCH_M) return true;
  }
  return false;
};
function webOf(shape: BuildingShape): Web {
  const known = webs.get(shape);
  if (known) return known;
  const { cells } = shape, n = cells.length, next: number[][] = cells.map(() => []), foot = new Uint8Array(n), rise = cells.map((q) => Math.abs(q.slope) * q.h[2]), points: Float64Array[] = [], of = (i: number): Float64Array => (points[i] ??= grains(cells[i]));
  const B = new Float64Array(n * 6);
  cells.forEach(({ c, h, yaw }, i) => { const p = Math.abs(Math.cos(yaw)), q = Math.abs(Math.sin(yaw)), rx = h[0] * p + h[2] * q + SLACK_M, ry = h[1] + rise[i] + SLACK_M, rz = h[0] * q + h[2] * p + SLACK_M; B.set([c[0] - rx, c[0] + rx, c[1] - ry, c[1] + ry, c[2] - rz, c[2] + rz], i * 6); });
  const axes = cells.map(({ yaw }) => [yaw, yaw + Math.PI / 2].map((t) => [Math.cos(t), -Math.sin(t)] as const)), turn = cells.map(({ yaw }) => [Math.cos(yaw), Math.sin(yaw)] as const);
  const reach = (i: number, x: number, z: number) => { const q = cells[i], [c, s] = turn[i]; return Math.abs(x * c - z * s) * q.h[0] + Math.abs(x * s + z * c) * q.h[2]; };
  for (let i = 0; i < n; i++) for (let j = i + 1, p = i * 6, q = j * 6; j < n; j++, q += 6) {
    if (B[q] > B[p + 1] || B[q + 1] < B[p] || B[q + 4] > B[p + 5] || B[q + 5] < B[p + 4] || B[q + 2] > B[p + 3] || B[q + 3] < B[p + 2]) continue;
    const a = cells[i], b = cells[j], dx = b.c[0] - a.c[0], dz = b.c[2] - a.c[2];
    if (Math.abs(b.c[1] - a.c[1]) > a.h[1] + b.h[1] + rise[i] + rise[j] + TOUCH_M) continue;
    const apart = ([x, z]: readonly [number, number]) => Math.abs(dx * x + dz * z) > reach(i, x, z) + reach(j, x, z) + TOUCH_M;
    if (!axes[i]!.some(apart) && !axes[j]!.some(apart) && (near(b, of(i)) || near(a, of(j)))) { next[i]!.push(j); next[j]!.push(i); }
  }
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const group = [i];
    seen[i] = 1;
    for (let k = 0; k < group.length; k++) for (const j of next[group[k]]) if (!seen[j]) { seen[j] = 1; group.push(j); }
    const low = (j: number) => cells[j].c[1] - cells[j].h[1] - rise[j], floor = Math.max(0, Math.min(...group.map(low))) + FOOT_M;
    for (const j of group) if (low(j) < floor) foot[j] = 1;
  }
  const web = { next, foot };
  webs.set(shape, web);
  return web;
}

export function loosened(shape: BuildingShape, alive: Uint8Array, push: readonly [x: number, z: number], out: Loose[]): Loose[] {
  out.length = 0;
  const { cells } = shape, taken = new Set<number>();
  for (const t of shape.topples) {
    let stand = 0, x = 0, z = 0, gx = 0, gz = 0;
    for (const i of t.base) { const c = cells[i].c; x += c[0]; z += c[2]; stand += alive[i]; }
    if (stand >= t.need * t.base.length) continue;
    x /= t.base.length; z /= t.base.length;
    for (const i of t.base) if (!alive[i]) { gx += cells[i].c[0] - x; gz += cells[i].c[2] - z; }
    if (Math.hypot(gx, gz) < 0.5) { gx = push[0]; gz = push[1]; }
    const l = Math.hypot(gx, gz), way = l > 1e-3 ? [gx / l, gz / l] as const : [0, 1] as const;
    for (const i of t.load) if (alive[i] && !taken.has(i)) { taken.add(i); out.push({ cell: i, way, arm: Math.max(0, cells[i].c[1] - t.above) }); }
  }
  for (let k = 0; k < cells.length; k++) {
    const q = cells[k];
    if (!alive[k] || !q.sup.length || taken.has(k)) continue;
    let held = 0;
    for (const [i, w] of q.sup) if (alive[i]) held += w;
    if (held < q.need - 1e-6) { taken.add(k); out.push({ cell: k, way: null, arm: 0 }); }
  }
  const { next, foot } = webOf(shape), firm = new Uint8Array(cells.length), todo: number[] = [];
  for (let k = 0; k < cells.length; k++) if (alive[k] && foot[k]) { firm[k] = 1; todo.push(k); }
  while (todo.length) for (const j of next[todo.pop()!]) if (alive[j] && !firm[j]) { firm[j] = 1; todo.push(j); }
  for (let k = 0; k < cells.length; k++) if (alive[k] && !firm[k] && !taken.has(k)) out.push({ cell: k, way: null, arm: 0 });
  return out;
}

export const MAX_PUSH = 3.7;
export const pushT = (massT: number, speed: number): number => massT * clamp(0.62 + 0.07 * speed + 0.0024 * speed * speed, 0.62, MAX_PUSH);
export const pushesThrough = (massT: number, speed: number, crushT: number): boolean => crushT <= pushT(massT, speed);
export function strip(shape: BuildingShape, { form, c, h, mat }: Cell, widthM: number): number {
  if (form.t !== 'panel') return 0;
  const { levels, thick } = shape.walls[form.wall], top = c[1] + h[1], above = Math.max(0, levels[levels.length - 1] - top - CARRIED_M);
  return (MATS[mat].density / 1000) * thick * Math.min(widthM, 2 * h[0]) * (1.1 * h[1] + 1.6 * above);
}
const CARRIED_M = 3;
export const speedKept = (massT: number, loadT: number, speed: number, crushT: number): number => (massT / (massT + loadT)) * (1 - 0.45 * Math.min(1, crushT / pushT(massT, speed)) ** 4);
