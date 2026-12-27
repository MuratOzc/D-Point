import type { MapId, Team } from '../../core/types/ids.ts';
import type { BattleMap } from '../types.ts';

export interface Battlefield {
  half: number;
  tickets: number;
  zones: BattleMap['zones'];
  starts: Record<Team, BattleMap['spawns'][Team]['ground']>;
}

const SIDE = 6;
export const SMALL: Record<MapId, Battlefield> = {
  valley: {
    half: 600, tickets: 300,
    zones: [{ id: 'A', x: -241, z: -21, radius: 40, label: 'West Road' }, { id: 'B', x: 20, z: 0, radius: 45, label: 'Saint-Orme' }, { id: 'D', x: 286, z: 27, radius: 40, label: 'East Road' }],
    starts: {
      blue: [{ x: -200, z: 400, yaw: -3.04 }, { x: 40, z: 380, yaw: -3.09 }, { x: 180, z: 380, yaw: 2.85 }],
      red: [{ x: -360, z: -480, yaw: 0.25 }, { x: 60, z: -420, yaw: -0.09 }, { x: 360, z: -360, yaw: -0.19 }],
    },
  },
  desert: {
    half: 600, tickets: 300,
    zones: [{ id: 'A', x: -251, z: 47, radius: 40, label: 'Caravan Road' }, { id: 'B', x: 6, z: 2, radius: 45, label: 'Old Town' }, { id: 'D', x: 218, z: 2, radius: 40, label: 'East Road' }],
    starts: {
      blue: [{ x: -151, z: 365, yaw: -2.84 }, { x: 66, z: 320, yaw: -2.96 }, { x: 258, z: 320, yaw: -3.02 }],
      red: [{ x: -211, z: -290, yaw: -0.12 }, { x: -54, z: -290, yaw: 0.2 }, { x: 228, z: -260, yaw: -0.04 }],
    },
  },
  snow: {
    half: 600, tickets: 300,
    zones: [{ id: 'A', x: -346, z: 30, radius: 40, label: 'Mine Road' }, { id: 'B', x: -92, z: 0, radius: 45, label: 'Hvitdal' }, { id: 'D', x: 150, z: 40, radius: 40, label: 'Lake Shore' }],
    starts: {
      blue: [{ x: -326, z: 350, yaw: -3.08 }, { x: -72, z: 335, yaw: -3.08 }, { x: 70, z: 380, yaw: 2.91 }],
      red: [{ x: -286, z: -335, yaw: -0.16 }, { x: -12, z: -335, yaw: -0.23 }, { x: 110, z: -320, yaw: 0.11 }],
    },
  },
  city: {
    half: 480, tickets: 300,
    zones: [{ id: 'A', x: -241, z: -3, radius: 40, label: 'West Bank' }, { id: 'B', x: 25, z: -10, radius: 45, label: 'Tram Square' }, { id: 'D', x: 291, z: 2, radius: 40, label: 'Station Road' }],
    starts: {
      blue: [{ x: -281, z: 285, yaw: 3.0 }, { x: -15, z: 330, yaw: 3.02 }, { x: 271, z: 300, yaw: 3.07 }],
      red: [{ x: -381, z: -335, yaw: 0.4 }, { x: 5, z: -345, yaw: 0.06 }, { x: 291, z: -300, yaw: 0.0 }],
    },
  },
  coast: {
    half: 600, tickets: 300,
    zones: [{ id: 'A', x: -418, z: 0, radius: 40, label: 'Harbour Street' }, { id: 'B', x: -168, z: 0, radius: 45, label: 'Piazza' }, { id: 'D', x: 82, z: 1, radius: 40, label: 'Upper Town' }],
    starts: {
      blue: [{ x: -338, z: 335, yaw: -2.91 }, { x: -208, z: 320, yaw: 3.02 }, { x: 182, z: 440, yaw: -2.92 }],
      red: [{ x: -358, z: -335, yaw: -0.18 }, { x: -208, z: -320, yaw: 0.12 }, { x: 182, z: -335, yaw: -0.29 }],
    },
  },
};
export const smallField = (map: MapId, own: number, foes: number): Battlefield | undefined => (own === SIDE && foes === SIDE ? SMALL[map] : undefined);

export function markOf(field: Battlefield): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(field)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36);
}
