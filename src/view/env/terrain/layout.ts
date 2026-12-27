import type { MapId } from '../../../core/types/ids.ts';
import type { Bore } from '../../../world/design/plan.ts';
import type { GameMap } from '../../../world/map.ts';
import { mapInfo } from '../../../world/maps/list.ts';
import { SPUR, TUNNEL } from '../../../world/maps/snow/layout.ts';
import { LARGE } from '../../../world/terrain/grid.ts';

export interface Layout { id: MapId; core: Pick<GameMap['core'], 'n' | 'cell' | 'half'>; splat: Pick<GameMap['splat'], 'n' | 'cell'>; bores: readonly Bore[]; ledges: boolean; iceFields: number; }
const ICE_FIELDS = 3;
const CITY = { core: 896, cell: 1, cover: 2 };
const BORES: Partial<Record<MapId, readonly Bore[]>> = { snow: [{ x: TUNNEL.x, z: TUNNEL.z, yaw: 0, length: TUNNEL.length, half: 6, y: SPUR.y, high: 8.6 }] };

export function layoutOf(id: MapId): Layout {
  const { core: half, cell, cover } = mapInfo(id).size === 'small' ? CITY : LARGE, n = (step: number) => (2 * half) / step + 1;
  return { id, core: { half, n: n(cell), cell }, splat: { n: n(cover), cell: cover }, bores: BORES[id] ?? [], ledges: id === 'coast', iceFields: id === 'snow' ? ICE_FIELDS : 0 };
}
