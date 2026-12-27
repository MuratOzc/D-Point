import { Quaternion, Vector3 } from 'three';
import { DEG, FOLD_SPAN, approach, clamp, damp, lerp, smooth, wrapPi } from '../../core/math.ts';
import { folded, pitchLimit } from '../../core/mount.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { Fitness } from '../damage/index.ts';
import { groundSpec } from './spec.ts';
import { groundMem } from './state.ts';

const a = new Vector3(), b = new Vector3(), q = new Quaternion();

const servo = (err: number, max: number, acc: number, gain: number) => {
  const e = Math.abs(err);
  return Math.sign(err) * Math.min(max, gain * e, Math.sqrt(1.6 * acc * e));
};

/** m/s: faster than the first folds a launcher, slower than the second raises it. */
const STOW_MS = 2.8, RAISE_MS = 1.4;
/** The arm must be up this far before the launcher can swing clear of the roof. */
const CLEAR = 0.5;

export const traverseGain = (def: GroundDef): number => (def.era === 'modern' || def.gun.byHand ? 9 : 6);

export function gunFloor(def: GroundDef, turretYaw: number): number {
  const min = def.gun.elevMin * DEG;
  return def.turret.yawLimit || min >= 0 ? min : min * (1 - 0.7 * smooth(118, 152, Math.abs(wrapPi(turretYaw)) / DEG));
}

export function aimTurret(v: VehicleState, def: GroundDef, input: ControlInput, fit: Fitness, elevation: number, dt: number): void {
  const m = groundMem(v, groundSpec(def)), stab = def.gun.stabilizer, modern = def.era === 'modern', locked = input.freeLook;
  const speed = Math.abs(v.trackL + v.trackR) / 2;
  m.aim.slerp(v.quat, 1 - Math.exp(-dt / 0.28));

  const holdPitch = locked ? 0 : stab === 'full' ? 1 - 0.12 * smooth(13, 20, speed) : stab === 'vertical' ? 1 - 0.75 * smooth(4, 10, speed) : def.gun.byHand ? 0.8 : 0;
  const holdYaw = locked ? 0 : stab === 'full' ? 1 - 0.1 * smooth(13, 20, speed) : def.gun.byHand ? 0.8 : 0;
  let yaw = v.turretYaw, pitch = v.gunPitch - elevation;
  if (!locked && input.aim.lengthSq() > 1e-6) {
    a.copy(input.aim).normalize();
    b.copy(a).applyQuaternion(q.copy(v.quat).invert());
    a.applyQuaternion(q.copy(m.aim).invert());
    const slowYaw = Math.atan2(a.x, a.z), slowPitch = Math.asin(clamp(a.y, -1, 1));
    yaw = slowYaw + wrapPi(Math.atan2(b.x, b.z) - slowYaw) * holdYaw;
    pitch = lerp(slowPitch, Math.asin(clamp(b.y, -1, 1)), holdPitch);
  }

  const down = folded(def, v.gunPitch), astern = !!def.gun.fold && (m.stowing = speed > STOW_MS || (m.stowing && speed > RAISE_MS)) || down > CLEAR;
  if (astern) yaw = Math.PI;
  const lim = def.turret.yawLimit, w = v.angVel;
  const maxYaw = def.turret.traverseDegS * DEG * fit.traverse, accYaw = maxYaw / (modern || def.gun.byHand ? 0.35 : 0.55) + 1e-6;
  let err: number;
  if (lim) err = clamp(wrapPi(yaw), lim[0] * DEG, lim[1] * DEG) - v.turretYaw;
  else {
    err = wrapPi(yaw - v.turretYaw);
    if (Math.abs(err) > 172 * DEG && Math.abs(m.yawRate) > 0.02) err = Math.abs(err) * Math.sign(m.yawRate);
  }
  m.yawRate = approach(m.yawRate, servo(err, maxYaw, accYaw, traverseGain(def)), accYaw * dt);
  const yawStep = (m.yawRate - w.y * holdYaw * (fit.traverse > 0 ? 1 : 0)) * dt;
  if (lim) {
    v.turretYaw = clamp(v.turretYaw + yawStep, lim[0] * DEG, lim[1] * DEG);
  } else v.turretYaw = wrapPi(v.turretYaw + yawStep);

  if (down > 0 || (astern && Math.abs(wrapPi(Math.PI - v.turretYaw)) < 1.5 * DEG && v.gunPitch > def.gun.elevMax * DEG - 1e-4)) {
    const step = (FOLD_SPAN / def.gun.fold!.seconds) * fit.elevate * dt;
    m.pitchRate = 0;
    v.gunPitch = clamp(v.gunPitch + (m.stowing ? step : -step), 0, pitchLimit(def));
    v.spread = settleSpread(def, v.spread, bloomOf(def, fit, speed, Math.abs(w.y), 1, 0), dt);
    return;
  }
  if (astern) pitch = Math.PI / 2;
  const maxPitch = def.gun.elevDegS * DEG * fit.elevate, accPitch = maxPitch / (modern ? 0.25 : 0.4) + 1e-6;
  const floor = gunFloor(def, v.turretYaw), ceil = def.gun.elevMax * DEG;
  m.pitchRate = approach(m.pitchRate, servo(clamp(pitch + elevation, floor, ceil) - v.gunPitch, maxPitch, accPitch, modern ? 10 : 7), accPitch * dt);
  const carry = (w.x * Math.cos(v.turretYaw) - w.z * Math.sin(v.turretYaw)) * holdPitch * (fit.elevate > 0 ? 1 : 0);
  const next = v.gunPitch + (m.pitchRate + clamp(carry, -0.9, 0.9)) * dt;
  v.gunPitch = clamp(next, Math.min(floor, v.gunPitch + maxPitch * dt * 2), ceil);

  const rock = Math.hypot(w.x, w.z), slew = Math.abs(m.yawRate) + Math.abs(m.pitchRate), turn = Math.abs(w.y);
  v.spread = settleSpread(def, v.spread, bloomOf(def, fit, speed, turn, slew, rock), dt);
}
export function bloomOf(def: GroundDef, fit: Fitness, speed: number, turn: number, slew: number, rock: number): number {
  const stab = def.gun.stabilizer;
  const bloom = stab === 'full' ? 0.1 + 0.04 * speed + 1.6 * smooth(12, 20, speed) + 1.2 * turn + 1.1 * slew + 2 * rock
    : stab === 'vertical' ? 0.2 + 0.4 * speed + 0.5 * Math.max(0, speed - 6) + 7 * turn + 5 * slew + 9 * rock
    : def.gun.byHand ? 0.5 + 0.32 * speed + 4 * turn + 3 * slew + 6 * rock
    : 0.22 + 1.1 * speed + 13 * turn + 8 * slew + 22 * rock;
  return Math.min(bloom, 30) / clamp(fit.aim, 0.25, 1);
}
export function settleSpread(def: GroundDef, was: number, goal: number, dt: number): number {
  const stab = def.gun.stabilizer;
  return damp(was, goal, goal > was ? 9 : stab === 'full' ? 3.2 : stab === 'vertical' ? 1.7 : 1.25, dt);
}
