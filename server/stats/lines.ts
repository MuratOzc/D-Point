import type { Era, MapId, Team, VehicleId } from '../../src/core/types/ids.ts';

export type BattleEnd = 'open' | 'tickets' | 'nuke' | 'time' | 'left' | 'stop' | 'crash';
export type SoloEnd = 'open' | 'won' | 'lost' | 'draw' | 'left';
export type Refusal = 'full' | 'address' | 'version' | 'password' | 'flood';
export interface Fighter { who: string; name: string; team: Team | null; used: Partial<Record<VehicleId, number>>; score: number; kills: number; deaths: number; assists: number; captures: number; }

/** Killer, 1 for a bot, victim, 1 for a bot, times. Without a killer the vehicle was lost to no enemy. */
export type Duel = [VehicleId | null, 0 | 1, VehicleId, 0 | 1, number];

export type Happening =
  | { what: 'start'; node: string }
  | { what: 'stop' }
  | { what: 'retired' }
  | { what: 'alive'; online: number }
  | { what: 'came'; visit: number; who: string; name: string }
  | { what: 'renamed'; visit: number; name: string }
  | { what: 'left'; visit: number }
  | { what: 'battle'; battle: number; from: string; lobby: string; private: boolean; map: MapId; era: Era; secs: number; end: BattleEnd; winner: Team | null; bots: number; people: Fighter[]; duels?: Duel[] }
  | { what: 'solo'; battle: string; who: string; name: string; map: MapId; vehicle: VehicleId; secs: number; end: SoloEnd; kills: number; deaths: number; drill?: true }
  | { what: 'error'; text: string; times: number }
  | { what: 'refused'; why: Refusal; times: number };
/** `run` names one life of the server: while IIS recycles, two of them write side by side. */
export type Line = { at: string; run: string } & Happening;

export const FILE = /^stats-\d{4}-\d{2}\.jsonl$/;
export const fileOf = (at: string): string => `stats-${at.slice(0, 7)}.jsonl`;
