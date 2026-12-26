import type { PropKind } from '../types.ts';

export type PlantKind =
  | 'pine' | 'spruce' | 'oak' | 'birch' | 'poplar' | 'willow' | 'linden' | 'apple' | 'baretree' | 'deadtree'
  | 'palm' | 'acacia' | 'olive' | 'cypress' | 'stonepine'
  | 'bush' | 'hedge' | 'scrub' | 'vine' | 'agave' | 'stump' | 'log';
export interface PlantInfo { shape: 'tree' | 'mass'; height: number; trunkR: number; crushT: number; variants: number; half: readonly [number, number, number];
  crown?: readonly [number, number, number];
}

const tree = (height: number, trunkR: number, crushT: number, variants: number, crown: readonly [number, number, number]): PlantInfo => ({ shape: 'tree', height, trunkR, crushT, variants, half: [trunkR, height / 2, trunkR], crown });
const mass = (half: readonly [number, number, number], crushT: number, variants: number): PlantInfo => ({ shape: 'mass', height: half[1] * 2, trunkR: 0, crushT, variants, half });

export const PLANTS: Record<PlantKind, PlantInfo> = {
  pine: tree(16, 0.22, 15, 4, [3.3, 7, 15]),
  spruce: tree(18, 0.22, 15, 4, [2.5, 0.4, 15]),
  oak: tree(12.5, 0.34, 36, 4, [4.8, 4, 11.6]),
  birch: tree(13, 0.15, 15, 4, [2.1, 3.8, 11.6]),
  poplar: tree(19, 0.26, 24, 3, [1.6, 3.5, 17.2]),
  willow: tree(9.5, 0.4, 36, 3, [3.8, 2.6, 8.8]),
  linden: tree(12, 0.24, 24, 3, [3.5, 3.9, 11]),
  apple: tree(4.4, 0.13, 12, 4, [2, 1.5, 4]),
  baretree: tree(12, 0.2, 15, 4, [3.6, 4.2, 11]),
  deadtree: tree(8, 0.22, 15, 4, [2, 2.4, 7.5]),
  palm: tree(10, 0.2, 15, 4, [2.5, 5.4, 9.6]),
  acacia: tree(5.5, 0.17, 15, 4, [3.2, 3.3, 5]),
  olive: tree(4.8, 0.26, 20, 4, [2.2, 1.4, 4.3]),
  cypress: tree(13, 0.18, 15, 3, [1, 1.2, 11.5]),
  stonepine: tree(11, 0.3, 24, 3, [4.2, 7, 10.3]),
  bush: mass([1.25, 0.95, 1.25], 3, 4),
  hedge: mass([2.25, 1.05, 0.9], 6, 4),
  scrub: mass([0.9, 0.55, 0.9], 2, 4),
  vine: mass([3, 0.8, 0.45], 3, 3),
  agave: mass([0.8, 0.55, 0.8], 2, 2),
  stump: mass([0.45, 0.4, 0.45], 12, 3),
  log: mass([3.2, 0.36, 0.42], 18, 3),
};
export const isPlant = (kind: PropKind): kind is PlantKind => Object.hasOwn(PLANTS, kind);
