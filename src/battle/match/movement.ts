import { Quaternion, Vector3 } from 'three';
import { G } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { DeathCause, VehicleState, WorldState } from '../../core/types/state.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import { stepAir } from '../air/index.ts';
import { fitness, type Fitness } from '../damage/index.ts';
import { kickHull, recoilImpulse, stepGround } from '../ground/index.ts';
import { dropAngle } from '../ballistics.ts';
import { AIR_CEILING_M, held } from './consts.ts';

export interface MoveResult { fate: DeathCause | null; crushed: number[]; rammed: { id: number; speed: number } | null; landing: number; }
const NONE: number[] = [];

export function zeroElevation(v: VehicleState, def: VehicleDef, zeroM: number): number {
  if (def.kind === 'air' || !(zeroM > 0)) return 0;
  const i = v.activeWeapon, sh = def.weapons[i]?.ammo[v.weapons[i]?.loaded ?? 0]?.shell;
  return sh ? dropAngle(sh, Math.min(zeroM, 6000)) : 0;
}
export const allowed = (w: Pick<WorldState, 'phase' | 'clock' | 'endReason'>, def: VehicleDef, i: ControlInput): ControlInput => (def.kind === 'ground' && held(w) ? { ...i, throttle: 0, steer: 0, brake: true } : i);
/** Online clients predict with this, so authoritative movement must not happen anywhere else. */
export function moveVehicle(v: VehicleState, def: VehicleDef, input: ControlInput, map: BattleMap, destroyed: ReadonlySet<number>, others: Iterable<VehicleState>, dt: number, fit: Fitness = fitness(v, def)): MoveResult {
  if (def.kind === 'ground') {
    const drive = v.repair.kind === 'repair' ? { ...input, throttle: 0, steer: 0, brake: true } : input;
    const r = stepGround(v, def, drive, fit, map, destroyed, others, zeroElevation(v, def, input.zeroM), dt);
    return { fate: r.drowned ? 'drowned' : null, crushed: r.crushed, rammed: r.rammed, landing: r.landing };
  }
  const r = stepAir(v, def, input, fit, map, dt, destroyed);
  const over = v.pos.y - AIR_CEILING_M;
  if (over > 0) v.vel.y -= Math.min(G, over * 0.01) * dt;
  return { fate: r.crashed ? 'crash' : r.breakup ? 'breakup' : null, crushed: NONE, rammed: null, landing: 0 };
}

const back = new Vector3();
export function kick(v: VehicleState, def: GroundDef, shell: ShellDef, dir: Vector3): void {
  if (shell.caliberMm < 20) return;
  kickHull(v, def, back.copy(dir).negate(), shell.motor ? recoilImpulse(shell) * 0.15 : recoilImpulse(shell));
}
export function facing(yaw: number, normal: Vector3 | null, out: Quaternion): Quaternion {
  out.setFromAxisAngle(back.set(0, 1, 0), yaw);
  return normal ? out.premultiply(new Quaternion().setFromUnitVectors(back.set(0, 1, 0), normal)) : out;
}
