import type { VehicleState } from '../../core/types/state.ts';
import type { GameSession } from '../../battle/session.ts';
import type { Stage } from '../stage/stage.ts';

export class Battle {
  session: GameSession | null = null;
  stage: Stage | null = null;
  autoplay = false;
  watched: VehicleState | null = null;

  get me() { return this.session?.world.players.get(this.session.localPlayerId) ?? null; }
  get vehicle(): VehicleState | null {
    const id = this.me?.vehicleId;
    const v = id === null || id === undefined ? undefined : this.session!.world.vehicles.get(id);
    return v?.alive ? v : null;
  }
}
