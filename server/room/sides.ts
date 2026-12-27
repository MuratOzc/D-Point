import { randomInt } from 'node:crypto';
import type { Team } from '../../src/core/types/ids.ts';
import type { BotFill } from '../../src/core/types/lobby.ts';
import type { WorldState } from '../../src/core/types/state.ts';
import { TEAMS, sideFull, sideOf, type Wish } from '../../src/net/sides.ts';
import { SIDES_LOCKED, sidesOpenS } from '../../src/battle/match/seats.ts';
import type { RoomOptions } from '../roomTypes.ts';
import type { Past, Seat, Seats } from './seat.ts';

const people = (seats: Iterable<Seat>, counts: (s: Seat) => boolean) => {
  const n = { blue: 0, red: 0 };
  for (const s of seats) if (counts(s)) n[s.team]++;
  return n;
};
type Limits = Pick<RoomOptions, 'private' | 'max'> & { bots: BotFill };

export function place(o: Limits, seats: Seats, w: WorldState | undefined, wish: Wish, by: string | null, purse: string, was?: Past): { team: Team; note?: string } {
  const friend = by === null ? undefined : seats.get(by), asked = friend?.team ?? (wish === 'auto' ? undefined : wish), want = asked ?? was?.team;
  const n = people(seats.values(), (s) => s.purse !== purse || s.cid !== null), why = want ? sideFull(o, n, want) : null;
  if (was && !was.choosing && w && sidesOpenS(w, was) <= 0 && (o.private || n[was.team] < sideOf(o.max))) return { team: was.team, ...(asked && asked !== was.team && { note: `${SIDES_LOCKED}. You are on ${was.team === 'blue' ? 'Blue' : 'Red'}` }) };
  if (want && !why) return { team: want };
  const d = n.blue - n.red, team = d < 0 ? 'blue' : d > 0 ? 'red' : TEAMS[randomInt(2)];
  return asked ? { team, note: `${why}. You are on ${team === 'blue' ? 'Blue' : 'Red'}` } : { team };
}

export function sideWanted(o: Limits, seats: Seats, s: Seat, wish: Wish): { want: Team; full: string | null } {
  const n = people(seats.values(), (x) => x !== s && (!x.choosing || o.bots === 'off')), want = wish !== 'auto' ? wish : n.blue === n.red ? s.team : n.blue < n.red ? 'blue' : 'red';
  return { want, full: sideFull(o, n, want) };
}
