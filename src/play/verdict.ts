import type { Team } from '../core/types/ids.ts';
import type { WorldState } from '../core/types/state.ts';

export interface Verdict { title: 'Victory' | 'Defeat' | 'Draw'; side: string; why: string; winner: Team | null; }
const NAME = { blue: 'Blue', red: 'Red' };

export function verdictOf({ winner, endReason }: Pick<WorldState, 'winner' | 'endReason'>, team: Team): Verdict {
  const title = winner === null ? 'Draw' : winner === team ? 'Victory' : 'Defeat', side = winner ? `${NAME[winner]} wins` : 'Nobody wins';
  const why = endReason === 'nuke' ? `${NAME[winner ?? team]} dropped the bomb.`
    : endReason === 'time' ? (winner ? `Time ran out with ${NAME[winner]} ahead.` : 'Time ran out with the teams level.')
    : winner ? `${NAME[winner === 'blue' ? 'red' : 'blue']} ran out of tickets.` : 'Both teams ran out of tickets.';
  return { title, side, why, winner };
}
