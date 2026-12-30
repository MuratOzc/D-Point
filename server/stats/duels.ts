import type { VehicleId } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { WorldState } from '../../src/core/types/state.ts';
import { picked } from '../../src/content/index.ts';
import type { Duel } from './lines.ts';

export class Duels {
  private readonly all = new Map<string, Duel>();

  see(w: Pick<WorldState, 'phase' | 'vehicles'>, events: readonly SimEvent[]) {
    if (w.phase !== 'battle') return;
    for (const e of events) {
      if (e.t !== 'kill') continue;
      const friendly = e.killerTeam === e.victimTeam, bot = (id: number | null) => (id !== null && w.vehicles.get(id)?.bot === false ? 0 : 1);
      const by: VehicleId | null = !friendly && e.killerDef ? picked(e.killerDef) : null, of = picked(e.victimDef);
      const who = [by, bot(friendly ? null : e.killerId), of, bot(e.victimId)] as const, key = who.join(), d = this.all.get(key);
      if (d) d[4]++; else this.all.set(key, [...who, 1]);
    }
  }
  get list(): Duel[] { return [...this.all.values()]; }
}
