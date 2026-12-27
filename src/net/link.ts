import type { MapId, Team, VehicleId } from '../core/types/ids.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { WorldState } from '../core/types/state.ts';
import type { GameSession } from '../battle/session.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { GameMap } from '../world/map.ts';
import type { ClientMsg, OfferWire, ServerMsg } from './protocol.ts';

export abstract class NetSession implements GameSession {
  readonly mode = 'online';
  abstract readonly world: WorldState;
  abstract readonly map: GameMap;
  abstract readonly localPlayerId: string;
  onRestart: ((next: Promise<NetSession>) => void) | null = null;
  onLost: ((reason: string) => void) | null = null;
  spawning = false;
  reconnecting = false;
  offers: OfferWire[] | null = null;
  refused: string | null = null;
  abstract take(vehicleId: number): string | null;
  abstract here(): void;
  abstract update(dt: number): void;
  abstract drainEvents(): SimEvent[];
  abstract setInput(input: ControlInput): void;
  abstract act(action: PlayerAction): void;
  abstract spawn(defId: VehicleId, opts: SpawnOptions): string | null;
  abstract chooseSide(side: Team): string | null;
  abstract vote(map: MapId): void;
  abstract dispose(): void;
}

export type MatchMsg = Extract<ServerMsg, { t: 'match' }>;
export interface NetLink {
  send(m: ClientMsg): void;
  sendBytes(b: Uint8Array<ArrayBuffer>): void;
  leave(): void;
}
