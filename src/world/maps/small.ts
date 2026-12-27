import type { MapId, Team } from '../../core/types/ids.ts';
import type { BattleMap } from '../types.ts';

export interface Battlefield {
  half: number;
  tickets: number;
  zones: BattleMap['zones'];
  starts: Record<Team, BattleMap['spawns'][Team]['ground']>;
}

const SIDE = 6;
export const SMALL: Partial<Record<MapId, Battlefield>> = {
  valley: {
    half: 600, tickets: 300,
    zones: [{ id: 'A', x: -241, z: -21, radius: 40, label: 'West Road' }, { id: 'B', x: 20, z: 0, radius: 45, label: 'Saint-Orme' }, { id: 'D', x: 286, z: 27, radius: 40, label: 'East Road' }],
    starts: {
      blue: [{ x: -200, z: 400, yaw: -3.04 }, { x: 40, z: 380, yaw: -3.09 }, { x: 180, z: 380, yaw: 2.85 }],
      red: [{ x: -360, z: -480, yaw: 0.25 }, { x: 60, z: -420, yaw: -0.09 }, { x: 360, z: -360, yaw: -0.19 }],
    },
  },
};
export const smallField = (map: MapId, own: number, foes: number): Battlefield | undefined => (own === SIDE && foes === SIDE ? SMALL[map] : undefined);

export function markOf(field: Battlefield): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(field)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36);
}
