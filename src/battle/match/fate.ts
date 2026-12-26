import { Vector3 } from 'three';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap, MapProp } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { skinTo, topOf } from '../../world/props/shape.ts';
import { RHO0, airSpec, density } from '../air/spec.ts';
import { groundSpec } from '../ground/spec.ts';
import type { VehRt } from './core.ts';

export type Fate = 'crash' | 'breakup' | 'drowned';
const near: MapProp[] = [], p = new Vector3(), left = new Vector3(), nose = new Vector3();
const SLACK_M = 4, SLACK_S = 0.06;

function touches(v: VehicleState, def: AirDef, map: BattleMap) {
  const half = def.wingSpan / 2, slack = SLACK_M + v.vel.length() * SLACK_S;
  left.set(half, 0, 0).applyQuaternion(v.quat);
  nose.set(0, 0, def.dims[2] / 2).applyQuaternion(v.quat);
  for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    p.copy(v.pos).addScaledVector(left, x).addScaledVector(nose, z);
    if (p.y < Math.max(map.height(p.x, p.z), map.waterLevel) + def.gearHeight + slack) return true;
  }
  const reach = Math.max(half, def.dims[2] / 2) + slack;
  return map.queryProps(v.pos.x, v.pos.z, reach, near).some((o) => o.solid && !o.deck && v.pos.y < topOf(o) + reach);
}
/** Must stay looser than the physics it checks, or an honest client's wreck comes back to life. */
export function fateFits(rt: VehRt, map: BattleMap, fate: Fate): boolean {
  const { v, def } = rt;
  if (def.kind === 'ground') return fate === 'drowned' && map.waterLevel - v.pos.y > groundSpec(def).deck - 0.5;
  if (fate === 'crash') return touches(v, def, map);
  const ias = v.vel.length() * Math.sqrt(density(v.pos.y) / RHO0);
  return fate === 'breakup' && (ias > airSpec(def).vne * 0.93 || v.gLoad > def.gLimit[1] * 0.75 || v.gLoad < def.gLimit[0] * 0.75);
}
export function inBuilding(v: VehicleState, map: BattleMap, destroyed: ReadonlySet<number>): boolean {
  return map.queryProps(v.pos.x, v.pos.z, 0.5, near).some((o) => o.solid && !o.deck && !destroyed.has(o.id) && skinTo(o, v.pos.x, v.pos.y, v.pos.z) < -1);
}
