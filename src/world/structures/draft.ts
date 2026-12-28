import { Rng } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import { LIGHT, MATS } from './materials.ts';
import type { Cell, CellMat, CellPart, Form, Plane, Topple, Wall } from './types.ts';

export type Sup = [cell: number, weight: number][];
export interface Patch { i: number; s0: number; s1: number; y0: number; y1: number; }
export interface Rect { x0: number; x1: number; z0: number; z1: number; }
export interface Grain { coarse: boolean; bulk: boolean; step: number; wide: number; }
export interface CellOpts { hp?: number; crushT?: number; need?: number; solid?: boolean; slope?: number; yaw?: number; massT?: number; }
const round = (v: number, n = 3) => { const k = 10 ** n; return Math.round(v * k) / k + 0; };
export const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);
export const share = (list: readonly Patch[], s0: number, s1: number, y: number): Sup =>
  list.filter((p) => p.y0 < y - 0.05 && p.y1 >= y - 0.05 && overlap(p.s0, p.s1, s0, s1) > 0.05).map((p) => [p.i, overlap(p.s0, p.s1, s0, s1)]);
export const scaled = (s: Sup, total: number): Sup => { const sum = s.reduce((a, [, w]) => a + w, 0); return sum > 0 ? s.map(([i, w]) => [i, (w * total) / sum]) : []; };

export class Draft {
  readonly cells: Cell[] = [];
  readonly walls: Wall[] = [];
  readonly planes: Plane[] = [];
  readonly topples: Topple[] = [];
  readonly patches: Patch[][] = [];
  readonly rng: Rng;
  constructor(seed: number) { this.rng = new Rng(seed * 7919 + 13); }
  add(name: string, part: CellPart, mat: CellMat, c: V3, h: V3, sup: Sup, form: Form, o: CellOpts = {}) {
    const m = MATS[mat], size = [h[0] * 2, h[1] * 2, h[2] * 2], vol = size[0] * size[1] * size[2], area = vol / Math.min(size[0], size[1], size[2]), flat = Math.max(size[0] * size[2], 0.1);
    if (!(vol > 0)) throw new Error(`${name}: empty cell`);
    const mass = o.massT ?? (part === 'roof' ? flat * (mat === 'sheet' || mat === 'glass' ? 0.035 : mat === 'concrete' ? 0.7 : mat === 'adobe' ? 0.4 : 0.13)
      : part === 'floor' ? flat * (mat === 'concrete' ? 0.6 : 0.06) : LIGHT[part] ? area * LIGHT[part] : (vol * m.density) / 1000);
    const total = sup.reduce((a, [, w]) => a + w, 0);
    this.cells.push({
      name, part, mat, c: [round(c[0]), round(c[1]), round(c[2])], h: [round(h[0]), round(h[1]), round(h[2])], yaw: o.yaw ?? 0, slope: round(o.slope ?? 0, 4),
      hp: Number((m.hp * (o.hp ?? 1) * Math.min(Math.max(area / 2.5, 0.4), 1.8)).toPrecision(3)), crushT: o.crushT ?? m.crushT, massT: Number(mass.toPrecision(3)), solid: o.solid ?? true,
      need: o.need ?? 0.5, sup: total > 0 ? sup.filter(([, w]) => w > 0).map(([i, w]) => [i, round(w / total)] as const) : [], form,
    });
    return this.cells.length - 1;
  }
  addWall(w: Omit<Wall, 'n' | 'yaw'>) {
    const [ux, uz] = w.u;
    this.walls.push({ ...w, n: [-uz + 0, ux], yaw: Math.atan2(-uz, ux) });
    this.patches.push([]);
    return this.walls.length - 1;
  }
  box(w: Wall, s0: number, s1: number, y0: number, y1: number, inset = 0, depth = w.thick): { c: V3; h: V3 } {
    const a = Math.max(s0, w.trim), b = Math.min(s1, w.length - w.trim), y = (y0 + y1) / 2, k = w.lean ? 1 - (w.lean * y * 2 * Math.tan(w.bend / 2)) / w.length : 1, mid = w.length / 2 + ((a + b) / 2 - w.length / 2) * k, e = inset + depth / 2 + w.lean * y;
    return { c: [w.o[0] + w.u[0] * mid - w.n[0] * e, y, w.o[1] + w.u[1] * mid - w.n[1] * e], h: [Math.max(0.02, ((b - a) / 2) * k), (y1 - y0) / 2, depth / 2] };
  }
  carriers(c: V3, h: V3, yaw: number, y: number, reach = 0.5): Sup {
    const hit = new Map<number, number>(), cs = Math.cos(yaw), sn = Math.sin(yaw), nx = h[0] > 1 ? 4 : 2, nz = h[2] > 1 ? 4 : 2;
    for (let a = 0; a <= nx; a++) for (let b = 0; b <= nz; b++) {
      const lx = ((a / nx) * 2 - 1) * h[0] * 0.96, lz = ((b / nz) * 2 - 1) * h[2] * 0.96, px = c[0] + lx * cs + lz * sn, pz = c[2] - lx * sn + lz * cs;
      this.cells.forEach((q, i) => {
        if (q.part === 'window' || q.part === 'door' || q.part === 'dressing') return;
        const qc = Math.cos(q.yaw), qs = Math.sin(q.yaw), dx = px - q.c[0], dz = pz - q.c[2], ux = dx * qc - dz * qs, uz = dx * qs + dz * qc;
        if (Math.abs(ux) > q.h[0] + 0.12 || Math.abs(uz) > q.h[2] + 0.12) return;
        const top = q.c[1] + q.h[1] + uz * q.slope;
        if (top > y - reach && top < y + 0.35 && q.c[1] - q.h[1] < y - 0.05) hit.set(i, (hit.get(i) ?? 0) + 1);
      });
    }
    return [...hit];
  }
}
