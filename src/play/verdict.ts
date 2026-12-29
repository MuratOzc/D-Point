import type { Team } from '../core/types/ids.ts';
import type { WorldState } from '../core/types/state.ts';
import { sideName } from '../battle/match/seats.ts';
import { named, phrase } from '../words/index.ts';

export interface Verdict { title: 'Victory' | 'Defeat' | 'Draw'; side: string; why: string; winner: Team | null; }

export function verdictOf({ winner, endReason, blocs }: Pick<WorldState, 'winner' | 'endReason' | 'blocs'>, team: Team): Verdict {
  const name = (t: Team) => named(sideName({ blocs }, t, team));
  const title = winner === null ? 'Draw' : winner === team ? 'Victory' : 'Defeat', side = winner ? phrase`${name(winner)} wins` : phrase`Nobody wins`;
  const why = endReason === 'nuke' ? phrase`${name(winner ?? team)} dropped the bomb.`
    : endReason === 'time' ? (winner ? phrase`Time ran out with ${name(winner)} ahead.` : phrase`Time ran out with the teams level.`)
    : winner ? phrase`${name(winner === 'blue' ? 'red' : 'blue')} ran out of tickets.` : phrase`Both teams ran out of tickets.`;
  return { title, side, why, winner };
}
