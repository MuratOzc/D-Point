import type { Crater } from '../../core/types/state.ts';
import type { MapProp, PropKind } from '../types.ts';
import { pushT } from '../structures/rules.ts';

const HEFT: Partial<Record<PropKind, number>> = { hulk: 26, container: 4, tram: 14, wagon: 10, loco: 46, tetrapod: 9, lander: 30, trawler: 18, orecart: 1.6 };
export const heftOf = (p: Pick<MapProp, 'kind'>): number => HEFT[p.kind] ?? 0;
export const movable = (heft: number, massT: number, speed: number): boolean => 0.55 * heft <= pushT(massT, Math.max(0, speed));
export const keptBy = (massT: number, heft: number): number => massT / (massT + heft);
export const tripS = (rolls: number, drop: number): number => Math.max(0.5, rolls * 0.9, drop > 0.5 ? Math.sqrt((2 * drop) / 9.81) : 0);
export const TRACK_M: Partial<Record<PropKind, number>> = { wagon: 0.19, loco: 0.19, orecart: 0.07 };
export const ROAM_M = 24;

const same = (a: Crater, b: Crater) => (b.shift ? a.shift?.id === b.shift.id : !!b.wall && a.wall?.id === b.wall.id && a.wall.y === b.wall.y && a.x === b.x && a.z === b.z);
export function record(list: Crater[], c: Crater): void {
  const i = c.shift || c.wall ? list.findIndex((k) => same(k, c)) : -1;
  if (i < 0) list.push(c); else list[i] = c;
}
export function news(now: readonly Crater[], had: readonly Crater[]): Crater[] {
  const own = (c: Crater) => !!(c.shift ?? c.wall), known = new Set(had.filter(own).map((c) => JSON.stringify(c)));
  let dug = had.length - known.size;
  return now.filter((c) => (own(c) ? !known.has(JSON.stringify(c)) : dug-- <= 0));
}
