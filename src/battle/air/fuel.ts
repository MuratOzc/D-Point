import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef, startsForward } from '../../content/index.ts';
import { airSpec, health } from './spec.ts';

const PROP_S = 2400, JET_S = 1500, BURNER = 3, FRONT_M = 95;
export const REFUEL_S = 24;

export function onOwnField(v: VehicleState, map: BattleMap): boolean {
  if (!v.grounded || v.vel.lengthSq() > 1.5 * 1.5) return false;
  if (startsForward(getDef(v.defId)) && map.spawns[v.team].ground.some((s) => Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < FRONT_M)) return true;
  const f = map.spawns[v.team].airfield, dx = v.pos.x - f.x, dz = v.pos.z - f.z, s = Math.sin(f.yaw), c = Math.cos(f.yaw);
  return Math.abs(dx * s + dz * c) <= f.length / 2 + 80 && Math.abs(dx * c - dz * s) <= 120;
}
/** Runs on the server for online players and on their own computer for the flight model: both must see the same throttle and tanks. */
export function stepFuel(v: VehicleState, def: AirDef, map: BattleMap, dt: number): void {
  let rate = v.throttle < 0.03 ? 0 : -(Math.min(1, v.throttle) * (v.throttle > 1.005 && !def.thrust.prop ? BURNER : 1)) / (def.thrust.prop ? PROP_S : JET_S);
  if (onOwnField(v, map) && v.fire <= 0) rate += 1 / REFUEL_S;
  else for (const i of airSpec(def).parts.fuel) { const hp = health(v, i); if (hp < 0.5) rate -= (0.5 - hp) / 45; }
  v.fuel = Math.min(1, Math.max(0, (v.fuel ?? 1) + rate * dt));
}
