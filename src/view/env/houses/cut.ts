import type { BuildingShape } from '../../../world/structures/types.ts';
import { drawShape } from './draw.ts';
import { bySide, type Side } from '../../gpu/sides.ts';
import { distantClean, layered, type Packed } from './shell.ts';

export interface Cut { all: Packed; clean: Packed; veil: number; bulk: number; distant: number; near: Side[]; far: Side[]; worn: number[]; }

export function cut(shape: BuildingShape, low: boolean): Cut[] {
  return (low ? (['far'] as const) : (['whole', 'far'] as const)).map((detail) => {
    const all = drawShape(shape, detail, low, false).pack(), { veil, bulk } = layered(all), clean = drawShape(shape, detail, low, true).pack(), distant = distantClean(clean), far = bySide(clean.index, clean.position, 0, distant), near = [...far, ...bySide(clean.index, clean.position, distant, clean.index.length)], worn = new Set<number>();
    for (const { aDat } of [all, clean]) for (let i = 0; i < aDat.length; i += 4) worn.add(aDat[i]).add(aDat[i + 3]);
    return { all, clean, veil, bulk, distant, near, far, worn: [...worn] };
  });
}
export const buffersOf = (cuts: readonly Cut[]): ArrayBufferLike[] => cuts.flatMap(({ all, clean }) => [...Object.values(all), ...Object.values(clean)].map((a: ArrayBufferView) => a.buffer));
