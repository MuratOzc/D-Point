import type { BattleMap, MapProp } from '../world/types.ts';
import { PLANTS, isPlant } from '../world/props/plants.ts';

export type Surroundings = 'open' | 'wood' | 'town';
const RADIUS_M = 45, CELL_M = 24, WALLS = 5, TREES = 9;
const known = new WeakMap<BattleMap, Map<number, Surroundings>>(), found: MapProp[] = [];

export function surroundings(map: BattleMap | null, x: number, z: number): Surroundings {
  if (!map) return 'open';
  let cells = known.get(map);
  if (!cells) known.set(map, (cells = new Map()));
  const i = Math.round(x / CELL_M), k = Math.round(z / CELL_M), key = i * 65536 + k;
  let is = cells.get(key);
  if (is === undefined) {
    found.length = 0;
    let trees = 0;
    const houses = new Set<number>();
    for (const p of map.queryProps(i * CELL_M, k * CELL_M, RADIUS_M, found)) {
      if (p.part) houses.add(p.part.of);
      else if (isPlant(p.kind) && PLANTS[p.kind].shape === 'tree') trees++;
    }
    cells.set(key, (is = houses.size >= WALLS ? 'town' : trees >= TREES ? 'wood' : 'open'));
  }
  return is;
}
