import type { Team, Era, Blocs, MapId } from './ids.ts';
import type { MatchPhase } from './state.ts';

export interface Ballot { maps: MapId[]; votes: number[]; mine: MapId | null; }
export type BattleSize = 6 | 12 | 32;
export interface LobbyInfo {
  id: string;
  name: string;
  host: string;
  map: MapId | null;
  playing: MapId;
  era: Era;
  players: number;
  max: number;
  sides: Record<Team, string[]>;
  bots: BotFill;
  tickets: Record<Team, number>;
  official: boolean;
  phase: MatchPhase;
  /** Players on each side, for the official battles. */
  size?: BattleSize;
  /** Seconds until the phase ends, as of `heardAt`: until the start in the warm-up, until the next map after the end. */
  clock: number;
  heardAt?: number;
  /** Nobody is in it: it stands still and begins when the first one joins. */
  asleep?: boolean;
  sleds?: boolean;
  blocs?: Blocs;
}
export type BotFill = 'off' | 'easy' | 'mixed' | 'hard';
