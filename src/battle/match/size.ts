import { clamp, lerp } from '../../core/math.ts';
import type { MapId } from '../../core/types/ids.ts';
import type { BattleSize } from '../../core/types/lobby.ts';
import type { WorldState } from '../../core/types/state.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { smallField } from '../../world/maps/small.ts';
import { BATTLE_S, MUSTER_S, SP } from './consts.ts';

export const SIDE_MAX = 32;
const USUAL = 10;
const DUEL_TICKETS = 150;
const FEW_SHARE = 0.5;

export const SIZES: readonly BattleSize[] = [32, 12, 6];
export const ROUND: Record<BattleSize, { lastsS: number; musterS: number; groundOnly: boolean }> = { 32: { lastsS: BATTLE_S, musterS: MUSTER_S, groundOnly: false }, 12: { lastsS: 1200, musterS: MUSTER_S, groundOnly: false }, 6: { lastsS: 480, musterS: MUSTER_S, groundOnly: true } };
export const sizeOf = (own: number, foes: number): BattleSize | undefined => SIZES.find((n) => n === own && n === foes);
export interface Stakes {
  tickets: number;
  bleed: number;
  startSp: number;
  trickle: number;
  idleCap: number;
}
export const usualStakes = (map: MapId, tickets = mapInfo(map).tickets): Stakes => ({ tickets, bleed: 1, startSp: SP.start, trickle: SP.trickle, idleCap: SP.idleCap });
export function stakesFor(map: MapId, own: number, foes: number): Stakes {
  if (!foes) return { tickets: 0, bleed: 0, startSp: SP.max, trickle: SP.max, idleCap: SP.max };
  const usual = usualStakes(map), tickets = smallField(map, own, foes)?.tickets ?? Math.max(DUEL_TICKETS, Math.round((usual.tickets * Math.sqrt(own * foes)) / USUAL / 50) * 50), share = tickets / usual.tickets, few = clamp(1 - share / FEW_SHARE, 0, 1);
  return { ...usual, tickets, bleed: Math.max(0.5, share), trickle: lerp(SP.trickle, 2, few), idleCap: few ? 800 : SP.idleCap };
}
export const freeRoam = (w: Pick<WorldState, 'stake'>): boolean => w.stake === 0;
export const waitingPays = (w: Pick<WorldState, 'stake' | 'mapId'>): boolean => w.stake < FEW_SHARE * mapInfo(w.mapId).tickets;
