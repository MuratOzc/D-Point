import { QUAY_FLOOR, QUAY_PARS } from './coast/ground.ts';
import { life } from './coast/life.ts';
import type { WaterLook } from '../terrain/water.ts';
import type { MapLook } from './index.ts';

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lee = (x: number, z: number) => 0.86 * smooth(-1115, -1060, x) * smooth(-285, -235, z) * (1 - smooth(120, 235, z - 0.35 * (x + 900)));
const WATER = { shallow: [0.10, 0.33, 0.32], deep: [0.008, 0.055, 0.105], clarity: 6.5, swell: 0.5, swellDir: [0.97, 0.24], chop: 0.8, foam: 1, storm: 4.2, lee } satisfies Partial<WaterLook>;
export const look: MapLook = {
  soil: { sand: {}, pave: {}, lush: { mean: [0.135, 0.125, 0.05] }, litter: { mean: [0.135, 0.108, 0.062], grain: [1 / 2.4, 0.9, 0.94, 0.35] } },
  glsl: { pars: QUAY_PARS, after: QUAY_FLOOR },
  water: WATER,
  extras: life(WATER),
  tint: { crag: [1.6, 1.62, 1.58] },
  grass: { species: 'macchia', height: 0.8, density: 0.6 },
  props: {
  },
};
