import type { SimEvent } from '../core/types/events.ts';
import type { MapId, Team, VehicleId } from '../core/types/ids.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { WorldState } from '../core/types/state.ts';
import type { BattleMap } from '../world/types.ts';

export interface GameSession {
  readonly mode: 'solo' | 'online';
  readonly world: WorldState;
  readonly map: BattleMap;
  readonly localPlayerId: string;
  readonly drill?: boolean;
  update(dt: number): void;
  drainEvents(): SimEvent[];
  setInput(input: ControlInput): void;
  act(action: PlayerAction): void;
  spawn(defId: VehicleId, opts: SpawnOptions): string | null;
  chooseSide(side: Team): string | null;
  vote(map: MapId): void;
  watch?(vehicleId: number | null): void;
  dispose(): void;
}
