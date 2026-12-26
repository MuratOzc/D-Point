import type { BuildingShape } from '../../world/structures/types.ts';
import { Hands } from '../gpu/hands.ts';
import type { Cut } from './houses/cut.ts';
import type { Fitting } from './houses/fit.ts';
import type { Heights, Shade } from './terrain/shade.ts';

export type Job = { t: 'grain' } | { t: 'ripples' } | { t: 'light'; core: Heights; coarse: Heights } | { t: 'cuts'; low: boolean; list: { shape: BuildingShape; fittings: readonly Fitting[] }[] };
export type Made = Uint8Array | Shade | Cut[][];
const hands = new Hands<Job, Made>(() => new Worker(new URL('./workshop.worker.ts', import.meta.url), { type: 'module' }), 2);

export const workshop = {
  grain: () => hands.ask({ t: 'grain' }) as Promise<Uint8Array>,
  ripples: () => hands.ask({ t: 'ripples' }) as Promise<Uint8Array>,
  light: (core: Heights, coarse: Heights) => hands.ask({ t: 'light', core, coarse }) as Promise<Shade>,
  cuts: (list: { shape: BuildingShape; fittings: readonly Fitting[] }[], low: boolean) => hands.ask({ t: 'cuts', low, list }) as Promise<Cut[][]>,
};
