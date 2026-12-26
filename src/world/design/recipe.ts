import type { MapId } from '../../core/types/ids.ts';
import type { PropKind } from '../types.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { MapSize, Pt } from '../terrain/grid.ts';
import type { Cover, FarCover } from '../terrain/ground.ts';
import type { Plan } from './plan.ts';
import type { Scatter } from './scatter.ts';
import type { Terrain } from '../terrain/relief.ts';
import type { WideDesign } from './wide.ts';

/** One battlefield. `design` runs once per map; everything random comes from `seed`, never from Math.random. */
export interface MapRecipe {
  id: MapId;
  seed: number;
  size: MapSize;
  water: number;
  base?: SurfaceKind;
  design(plan: Plan): MapDesign;
}
export interface MapDesign {
  relief(x: number, z: number): number;
  erosion?: { far?: number; near?: number; talusFar?: number; talusNear?: number; strength?: number };
  rough?: number;
  far?(x: number, z: number, y: number): number;
  near?(x: number, z: number, y: number, k: number, jag: number): number;
  sculpt?(t: Terrain): void;
  finish?(t: Terrain): void;
  shore?(x: number, z: number): number;
  flow?(x: number, z: number): Pt;
  build(s: Scatter): void;
  wood?(x: number, z: number, t: Terrain): number;
  woodFar?(x: number, z: number, y: number, slope: number): number;
  cover?(c: Cover): void;
  coverFar?(c: FarCover): void;
  rows?(x: number, z: number): number;
  dress(s: Scatter): void;
  scenery?: { kinds: PropKind[]; half: number; step: number; pick(x: number, z: number, y: number, r: number): number; rows?(put: (x: number, z: number, kind: number, scale: number) => void): void };
  wide?: WideDesign;
}
