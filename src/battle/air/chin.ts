import { Quaternion, Vector3 } from 'three';
import { DEG, approach, clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';

type Chin = NonNullable<NonNullable<AirDef['rotor']>['chin']>;
const d = new Vector3(), q = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

export function trackChin(v: VehicleState, g: Chin, aim: Vector3, dt: number): void {
  d.copy(aim).applyQuaternion(q.copy(v.quat).invert());
  const yaw = clamp(Math.atan2(d.x, d.z), -g.yaw[0] * DEG, g.yaw[1] * DEG), pitch = clamp(Math.asin(clamp(d.y / (d.length() || 1), -1, 1)), -g.down * DEG, g.up * DEG), step = g.slewDegS * DEG * dt;
  v.turretYaw = approach(v.turretYaw, yaw, step);
  v.gunPitch = approach(v.gunPitch, pitch, step);
}
const turn = (v: VehicleState) => q.setFromAxisAngle(Y, v.turretYaw).multiply(new Quaternion().setFromAxisAngle(X, -v.gunPitch));
export function chinMuzzle(v: VehicleState, g: Chin, m: Readonly<V3>, out: Vector3): Vector3 {
  return out.set(m[0] - g.foot[0], m[1] - g.foot[1], m[2] - g.foot[2]).applyQuaternion(turn(v)).add(d.set(...g.foot));
}
export const chinLine = (v: VehicleState, out: Vector3): Vector3 => out.set(0, 0, 1).applyQuaternion(turn(v)).applyQuaternion(v.quat);
