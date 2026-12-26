import type { BattleMap, MapProp } from '../types.ts';
import type { Crater } from '../../core/types/state.ts';
import { gapTo } from '../props/shape.ts';
import type { BuildingShape, Cell } from './types.ts';

export interface Hole { x: number; y: number; z: number; r: number; }
const faceOf = ({ walls }: BuildingShape, { form: f }: Cell) => (f.t === 'panel' ? (walls[f.wall].bend ? `b${walls[f.wall].wing}` : `w${f.wall}`) : f.t === 'roof' ? `r${f.plane}` : f.t === 'floor' ? `f${f.wing}_${f.y}` : null);
const near: MapProp[] = [];
export function beside(map: Pick<BattleMap, 'buildings' | 'queryProps'>, p: MapProp, x: number, y: number, z: number, r: number): { prop: MapProp; gap: number }[] {
  const { of, cell } = p.part!, { shape } = map.buildings![of]!, { cells } = shape, face = faceOf(shape, cells[cell]!);
  return face === null ? [] : map.queryProps(x, z, r, near).flatMap((prop) => {
    if (prop === p || prop.part?.of !== of || faceOf(shape, cells[prop.part.cell]!) !== face) return [];
    const gap = gapTo(prop, x, y, z);
    return gap < 0.8 * r ? [{ prop, gap }] : [];
  });
}

export class Holes {
  private readonly of = new Map<number, Hole[]>();
  get size(): number { return this.of.size; }
  cut(c: Crater, map: Pick<BattleMap, 'buildings' | 'queryProps' | 'props'>) {
    const { id, y } = c.wall!, p = map.props[id], hole: Hole = { x: c.x, y, z: c.z, r: c.radius };
    if (!p?.part || !this.opens(p, map)) return;
    for (const k of [id, ...beside(map, p, c.x, y, c.z, c.radius).map((q) => q.prop.id)]) {
      const list = this.of.get(k) ?? [], at = list.findIndex((h) => h.x === hole.x && h.y === y && h.z === hole.z);
      if (at < 0) list.push(hole); else list[at] = hole;
      this.of.set(k, list);
    }
  }
  private opens(p: MapProp, map: Pick<BattleMap, 'buildings'>) { const { shape } = map.buildings![p.part!.of]; return faceOf(shape, shape.cells[p.part!.cell]) !== null; }
  in(id: number): readonly Hole[] { return this.of.get(id) ?? NONE; }
  open(id: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const list = this.of.get(id);
    if (!list) return false;
    for (const h of list) {
      const x = h.x - ox, y = h.y - oy, z = h.z - oz, t = x * dx + y * dy + z * dz;
      if (x * x + y * y + z * z - t * t < CLEAR * h.r * h.r) return true;
    }
    return false;
  }
  clear() { this.of.clear(); }
}
const CLEAR = 0.8 ** 2, NONE: readonly Hole[] = [];
