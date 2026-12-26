import { Vector3 } from 'three';
import { clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';

const way = new Vector3(), nose = new Vector3();
const AHEAD_S = 14, CLEAR_M = 90;

function holdStill(v: VehicleState, out: ControlInput): void {
  out.pitch = out.roll = out.yaw = out.steer = 0;
  out.fire = out.fireSecondary = out.freeLook = false;
  out.throttle = 0.5;
  out.brake = true;
  out.aim.copy(nose.set(0, 0, 1).applyQuaternion(v.quat).setY(0).normalize());
}
export function holdCourse(v: VehicleState, def: AirDef, map: BattleMap, throttle: number, out: ControlInput): void {
  if (def.rotor) { holdStill(v, out); return; }
  out.pitch = out.roll = out.yaw = out.steer = 0;
  out.fire = out.fireSecondary = out.freeLook = false;
  out.brake = v.grounded;
  out.throttle = v.grounded ? 0 : Math.max(throttle, 0.75);
  way.set(v.vel.x, 0, v.vel.z);
  if (way.lengthSq() < 400) way.set(0, 0, 1).applyQuaternion(v.quat).setY(0);
  way.normalize();
  const speed = Math.max(v.vel.length(), def.stallMs), edge = map.airHalf * 0.92, fx = v.pos.x + way.x * speed * AHEAD_S, fz = v.pos.z + way.z * speed * AHEAD_S;
  if (Math.max(Math.abs(fx), Math.abs(fz)) > edge) way.set(-v.pos.x, 0, -v.pos.z).normalize();
  let climb = 0;
  if (!v.grounded) for (let t = 1; t <= AHEAD_S; t++) {
    const ground = Math.max(map.height(v.pos.x + way.x * speed * t, v.pos.z + way.z * speed * t), map.waterLevel);
    climb = Math.max(climb, (ground + CLEAR_M - v.pos.y) / (speed * t));
  }
  const up = Math.sin(clamp(Math.atan(climb), 0, 0.6));
  out.aim.copy(way).multiplyScalar(Math.sqrt(1 - up * up)).setY(up);
}
