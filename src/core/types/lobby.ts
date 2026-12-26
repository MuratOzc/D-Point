import type { Team, Era, Blocs, MapId } from './ids.ts';
import type { MatchPhase } from './state.ts';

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
  sleds?: boolean;
  blocs?: Blocs;
}
export type BotFill = 'off' | 'easy' | 'mixed' | 'hard';
