import type { Blocs, Era, MapId, Team, VehicleId } from '../src/core/types/ids.ts';
import type { BattleSize, BotFill } from '../src/core/types/lobby.ts';
import type { MatchPhase } from '../src/core/types/state.ts';
import type { ClientMsg } from '../src/net/protocol.ts';
import type { BattleNote } from './stats/battle.ts';
import { sideOf, type Wish } from '../src/net/sides.ts';
import { stakesFor, usualStakes, type Stakes } from '../src/battle/match/size.ts';

export interface RoomOptions {
  id: string;
  name: string;
  official: boolean;
  private: boolean;
  era: Era;
  sleds?: boolean;
  blocs?: Blocs;
  max: number;
  size?: BattleSize;
  bots?: BotFill;
  map: MapId | null;
  first: MapId;
  origin: string | null;
  tickets?: number;
  durationS?: number;
  warmupS?: number;
  owner?: string;
}
export const stakesOf = (o: Pick<RoomOptions, 'bots' | 'max' | 'tickets'>, map: MapId): Stakes => (!o.bots || o.bots === 'off' || o.tickets !== undefined ? usualStakes(map, o.tickets) : stakesFor(map, sideOf(o.max), sideOf(o.max)));
export interface RoomInfo { players: number; seats: number; sides: Record<Team, string[]>; tickets: Record<Team, number>; phase: MatchPhase; clock: number; waits?: boolean; map: MapId; blocs?: Blocs; host: string | null; }
export interface RoomStats { tickMs: number; tickMaxMs: number; ticks: number; vehicles: number; shells: number; matches: number; rejected: number; }

export type Payload = string | Uint8Array<ArrayBuffer>;
export interface RoomHost {
  send(cids: number[], data: Payload): void;
  drop(cid: number, reason: string): void;
  info(i: RoomInfo): void;
}
export const MOVED = 'moved';
export interface TestOrder { player?: string; into?: VehicleId; at?: [x: number, z: number, yaw: number]; sp?: number; kills?: number; clock?: number; }
export type ToRoom =
  /** `who` identifies the person behind the connection as well as the server can, for bans. */
  | { k: 'join'; cid: number; name: string; token: string | null; ping: number; who: string; side?: Wish; by?: string | null }
  | { k: 'leave'; cid: number; hard: boolean }
  | { k: 'msg'; cid: number; m: ClientMsg }
  | { k: 'input'; cid: number; b: Uint8Array }
  | { k: 'ping'; cid: number; ms: number }
  | { k: 'busy'; cid: number; on: boolean }
  | { k: 'retire' }
  | { k: 'test'; o: TestOrder };
export type FromRoom =
  | { k: 'out'; list: [number[], Payload][] }
  | { k: 'drop'; cid: number; reason: string }
  | { k: 'info'; i: RoomInfo; s: RoomStats; n: BattleNote | null };
