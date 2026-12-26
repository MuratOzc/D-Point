import { Quaternion, Vector3 } from 'three';
import type { GroundDef, VehicleDef } from '../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG, clamp, wrapPi } from '../../src/core/math.ts';
import type { Pose } from '../../src/net/protocol.ts';
import { buried } from '../../src/battle/ground/collide.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import type { Seat } from './seat.ts';

const AHEAD = new Vector3(0, 0, 1);
const WALL_DEEP_M = 1, WALL_STEP_M = 1.5;
const nose = new Vector3(), turned = new Vector3(), probe = { pos: new Vector3(), quat: new Quaternion() };

export function reached(v: VehicleState, p: Pose, at: number, time: number) {
  const v2 = v.vel.lengthSq();
  return v2 < 9 ? at : clamp(time - nose.copy(v.pos).sub(p.pos).dot(v.vel) / v2, at - 0.25, at + 0.05);
}
export function limitTurret(s: Seat, v: VehicleState, def: GroundDef, p: Pose, now: number) {
  const rate = (def.turret.traverseDegS * 1.3 + def.hullTraverseDegS * 1.5) * DEG, dt = now - s.turretAt;
  s.turretAt = now;
  s.turret = Math.min(s.turret + rate * dt, rate * 0.6 + 0.1);
  const turn = wrapPi(p.turretYaw - v.turretYaw), step = clamp(turn, -s.turret, s.turret);
  s.turret -= Math.abs(step);
  if (step !== turn) p.turretYaw = wrapPi(v.turretYaw + step);
}
export function whirls(s: Seat, v: VehicleState, def: VehicleDef, to: Pose, now: number) {
  const air = def.kind === 'air', rate = (air ? def.rates.pitchDegS * 1.5 + 30 : def.hullTraverseDegS * 1.5 + 60) * DEG, burst = (air ? 20 : 30) * DEG, dt = Math.min(now - s.spinAt, 2);
  s.spinAt = now;
  s.spin = dt > 0.1 ? Math.min(s.spin, burst) + rate * dt : s.spin > burst ? Math.max(burst, s.spin - rate * dt) : Math.min(burst, s.spin + rate * dt);
  const turn = nose.copy(AHEAD).applyQuaternion(v.quat).angleTo(turned.copy(AHEAD).applyQuaternion(to.quat));
  if (turn > s.spin) return true;
  s.spin -= turn;
  return false;
}
export function throughWall(sim: MatchSim, v: VehicleState, def: GroundDef, to: Pose, quiet: number) {
  const { map, world } = sim, at = probe, n = quiet > 0.25 ? 1 : clamp(Math.ceil(v.pos.distanceTo(to.pos) / WALL_STEP_M), 1, 16);
  for (let i = 1; i <= n; i++) {
    at.pos.lerpVectors(v.pos, to.pos, i / n);
    at.quat.slerpQuaternions(v.quat, to.quat, i / n);
    const deep = buried(at, def, map, world.destroyed);
    if (deep > WALL_DEEP_M && deep > buried(v, def, map, world.destroyed) + 0.05) return true;
  }
  return false;
}
