import { randomBytes } from 'node:crypto';
import type { Team } from '../../src/core/types/ids.ts';
import type { PlayerState, VehicleState, WorldState } from '../../src/core/types/state.ts';
import type { Wish } from '../../src/net/sides.ts';
import { SenderClock } from '../../src/net/clock.ts';
import type { Steps } from '../../src/net/poses.ts';
import type { ClientMsg, PlayerWire, StatWire } from '../../src/net/protocol.ts';
import type { Patience } from '../../src/battle/match/patience.ts';

export interface Fx { tick: number; bytes: Uint8Array; owner: number; x: number; z: number; small: boolean; }
export type SpawnMsg = Extract<ClientMsg, { t: 'spawn' }>;
export interface Loan { bot: string; vehicle: number; name: string; }
export interface Past extends Pick<PlayerState, 'sp' | 'respawnAt' | 'team' | 'fought'> { choosing: boolean; entry: boolean; loan: Loan | null; patience: Patience; }
export interface Seat {
  id: string;
  team: Team;
  wish: Wish;
  friend: string | null;
  choosing: boolean;
  seated: boolean;
  entry: boolean;
  loan: Loan | null;
  taking: { req: number; vehicle: number; until: number } | null;
  offer: string;
  token: string;
  name: string;
  who: string;
  purse: string;
  cid: number | null;
  lostAt: number;
  activeAt: number;
  ready: boolean;
  print: string;
  ping: number;
  lag: number;
  inputAt: number;
  begins: boolean;
  turret: number;
  turretAt: number;
  spin: number;
  spinAt: number;
  echo: { stamp: number; at: number; dated: number } | null;
  clock: SenderClock;
  busy: boolean;
  fix: number;
  aim: { x: number; y: number; z: number };
  sent: Map<number, { tick: number; steps: Steps }>;
  stats: Map<number, StatWire>;
  players: Map<string, PlayerWire>;
  fx: Fx[];
  known: Map<number, number>;
  eye: number | null;
  riding: number | null;
  early: SpawnMsg | null;
}
export type Seats = ReadonlyMap<string, Seat>;

type Taken = Pick<Seat, 'id' | 'team' | 'wish' | 'friend' | 'choosing' | 'entry' | 'loan' | 'name' | 'who' | 'purse' | 'cid' | 'activeAt' | 'ping'>;
export const newSeat = (o: Taken): Seat => ({
  ...o, seated: false, taking: null, offer: 'null', token: randomBytes(18).toString('base64url'), lostAt: 0, ready: false, print: '', lag: 0, inputAt: 0, begins: false, turret: 0, turretAt: 0, spin: 0, spinAt: 0, echo: null, clock: new SenderClock(), busy: false,
  fix: 0, aim: { x: 0, y: 0, z: 1 }, sent: new Map(), stats: new Map(), players: new Map(), fx: [], known: new Map(), eye: null, riding: null, early: null,
});
export function forget(s: Seat) {
  s.sent.clear();
  s.stats.clear();
  s.players.clear();
  s.known.clear();
  s.early = null;
  s.riding = null;
  s.offer = 'null';
  s.fx = [];
  s.fix = 0;
  s.clock = new SenderClock();
}
export function vehicleOf(world: WorldState, s: Seat) {
  const id = world.players.get(s.id)?.vehicleId;
  return id === null || id === undefined ? undefined : world.vehicles.get(id);
}
export function eyeOf(world: WorldState, s: Seat) {
  const own = vehicleOf(world, s), mate = own?.alive || s.riding === null ? undefined : world.vehicles.get(s.riding);
  return mate?.alive && mate.team === world.players.get(s.id)?.team ? mate : own;
}
export function audience(world: WorldState, s: Seat, v: VehicleState) {
  return v.playerId === s.id ? 'own' : world.players.get(s.id)?.team === v.team ? 'ally' : 'enemy';
}
