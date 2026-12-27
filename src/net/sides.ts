import type { BotFill } from '../core/types/lobby.ts';
import type { Blocs, Team } from '../core/types/ids.ts';
import { sideName } from '../battle/match/seats.ts';

export type Wish = Team | 'auto';
export const TEAMS = ['blue', 'red'] as const satisfies readonly Team[];
export const otherSide = (t: Team): Team => (t === 'blue' ? 'red' : 'blue');
export const sideOf = (max: number): number => Math.ceil(max / 2);

export function sideFull(lobby: { private: boolean; bots: BotFill; max: number; blocs?: Blocs }, people: Readonly<Record<Team, number>>, team: Team): string | null {
  if (lobby.private) return null;
  const name = sideName(lobby, team);
  if (people[team] >= sideOf(lobby.max)) return `${name} is full`;
  return lobby.bots === 'off' && people[team] > people[otherSide(team)] ? `${name} already has more players` : null;
}
