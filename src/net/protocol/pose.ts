import { Quaternion, Vector3 } from 'three';
import type { FlapSetting } from '../../core/types/state.ts';

export interface Pose {
  pos: Vector3; quat: Quaternion; vel: Vector3; angVel: Vector3;
  turretYaw: number; gunPitch: number; trackL: number; trackR: number; rpm: number; gear: number; grounded: boolean;
  throttle: number; afterburner: boolean; gLoad: number; aoa: number; stick: Vector3; gearDown: boolean; flaps?: number; flapsSet?: FlapSetting; gEffect: number; spread: number;
}
export const newPose = (): Pose => ({
  pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), angVel: new Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0, gear: 0,
  grounded: true, throttle: 0, afterburner: false, gLoad: 1, aoa: 0, stick: new Vector3(), gearDown: false, gEffect: 0, spread: 0,
});
export const copyPose = <T extends Pose>(to: T, a: Pose): T => {
  to.pos.copy(a.pos); to.quat.copy(a.quat); to.vel.copy(a.vel); to.angVel.copy(a.angVel); to.stick.copy(a.stick);
  to.turretYaw = a.turretYaw; to.gunPitch = a.gunPitch; to.trackL = a.trackL; to.trackR = a.trackR; to.rpm = a.rpm; to.gear = a.gear; to.grounded = a.grounded;
  to.throttle = a.throttle; to.afterburner = a.afterburner; to.gLoad = a.gLoad; to.aoa = a.aoa; to.gearDown = a.gearDown; to.flaps = a.flaps; to.flapsSet = a.flapsSet; to.gEffect = a.gEffect; to.spread = a.spread;
  return to;
};

export type PoseArray = number[];
export const poseArray = (v: Pose): PoseArray => [...v.pos.toArray(), ...v.quat.toArray(), ...v.vel.toArray(), v.turretYaw, v.gunPitch, v.throttle].map((x) => Math.round(x * 1e5) / 1e5);
export function applyPoseArray(v: Pose, a: PoseArray): void {
  v.pos.fromArray(a, 0); v.quat.fromArray(a, 3).normalize(); v.vel.fromArray(a, 7);
  v.turretYaw = a[10]; v.gunPitch = a[11]; v.throttle = a[12];
}
