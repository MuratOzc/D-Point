import type { BuildingShape } from '../../../world/structures/types.ts';
import { workshop } from '../workshop.ts';
import { cut, type Cut } from './cut.ts';
import { fittingsOf } from './fit.ts';

const BATCH = 6;
const made = { low: new WeakMap<BuildingShape, Cut[]>(), rest: new WeakMap<BuildingShape, Cut[]>() }, coming = { low: new WeakMap<BuildingShape, Promise<void>>(), rest: new WeakMap<BuildingShape, Promise<void>>() };
const kind = (low: boolean) => (low ? 'low' : 'rest');

/** The fittings of the shapes must be loaded. */
export async function loadCuts(shapes: readonly BuildingShape[], low: boolean): Promise<void> {
  const k = kind(low), all = [...new Set(shapes)], open = all.filter((s) => !made[k].has(s) && !coming[k].has(s));
  for (let i = 0; i < open.length; i += BATCH) {
    const some = open.slice(i, i + BATCH), p = workshop.cuts(some.map((shape) => ({ shape, fittings: low ? [] : fittingsOf(shape) })), low)
      .then((cuts) => { some.forEach((s, j) => made[k].set(s, cuts[j])); }, () => {}).finally(() => { for (const s of some) coming[k].delete(s); });
    for (const s of some) coming[k].set(s, p);
  }
  await Promise.all(all.map((s) => coming[k].get(s)));
}
export function cutsOf(shape: BuildingShape, low: boolean): Cut[] {
  const own = made[kind(low)], had = own.get(shape);
  own.delete(shape);
  return had ?? cut(shape, low);
}
