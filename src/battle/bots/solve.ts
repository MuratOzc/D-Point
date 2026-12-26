import { Vector3 } from 'three';
import type { ShellDef } from '../../core/types/weapons.ts';
import { dropAngle, flightTime } from '../ballistics.ts';

export interface Solution { t: number; range: number; }
export function solveAim(from: Vector3, fromVel: Vector3, target: Vector3, targetVel: Vector3, shell: ShellDef, rangeScale: number, leadScale: number, out: Vector3): Solution {
  let t = 0, range = from.distanceTo(target);
  for (let i = 0; i < 4; i++) {
    t = Math.min(8, flightTime(shell, range));
    out.set(
      target.x + (targetVel.x * leadScale - fromVel.x) * t,
      target.y + (targetVel.y * leadScale - fromVel.y) * t,
      target.z + (targetVel.z * leadScale - fromVel.z) * t,
    );
    range = out.distanceTo(from);
  }
  out.y += Math.tan(dropAngle(shell, Math.min(range * rangeScale, 6000))) * range;
  out.sub(from).normalize();
  return { t, range };
}
