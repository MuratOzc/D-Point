import { openMap } from '../../server/maps.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { GameMap } from '../../src/world/map.ts';
import { BUILT, madeMaps } from '../../tools/made-maps.ts';

export type { GameMap };

const checked = new Set<MapId>();
export const finished = (): void => { madeMaps(); process.env.MAPS_FOLDER = BUILT; };
export const printOf = (id: MapId): string => /-(\w+)\.bin$/.exec(madeMaps()[id])![1];
export function createMap(id: MapId): Promise<GameMap> {
  if (!checked.has(id)) madeMaps([id]);
  checked.add(id);
  process.env.MAPS_FOLDER = BUILT;
  return openMap(id);
}
