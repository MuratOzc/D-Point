import type { PartState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';

export type { HitContext } from './job.ts';
export { resolveHit, sweepVehicle } from './direct.ts';
export { resolveBlast } from './explosive.ts';
export { probeArmor, type Probe } from './probe.ts';
export { fitness, moduleHealth, repairModules, tickDamage, type Fitness } from './tick.ts';
export { eraIndices, eraSpent, minCrew, rackRounds, setEraSpent } from './state.ts';

export function freshParts(def: VehicleDef): { crew: PartState[]; modules: PartState[] } {
  return { crew: def.crew.map(() => ({ hp: 1, max: 1 })), modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })) };
}
