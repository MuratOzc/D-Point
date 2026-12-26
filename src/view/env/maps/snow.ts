import type { V3 } from '../../../core/types/ids.ts';
import type { MapLook } from './index.ts';
import { extras } from './snow/extras.ts';
import { GROUND } from './snow/ground.ts';

const GRANITE: V3 = [0.70, 0.80, 0.97];

export const look: MapLook = {
  ...GROUND,
  wide: { from: 1870, dry: 0, lane: 2.2, laneFrom: 1700, laneTone: [1.4, 1.4, 1.4], road: 3.8, tone: [1.6, 1.6, 1.65] },
  snowLine: [90000, 90001],
  crown: [[0.030, 0.042, 0.036], [0.085, 0.105, 0.105], [0.026, 0.038, 0.034]],
  water: { shallow: [0.020, 0.050, 0.060], deep: [0.004, 0.012, 0.018], clarity: 1.2, bank: 0.1 },
  grass: { species: 'winter', height: 0.8, density: 0.7 },
  extras,
  tint: { rock: GRANITE, crag: GRANITE, wall: GRANITE },
};
