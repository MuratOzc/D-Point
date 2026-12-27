import { Quaternion, Vector3 } from 'three';
import { clamp, groupPose, v3, type GroupPose } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { SmokeCloud } from '../../core/types/state.ts';
import { emit, isAir, mountOf, notice, type Core, type VehRt } from './core.ts';

const SALVO = {
  modern: { grenades: 6, fan: 0.87, speedMs: 17.6, growS: 2, lifeS: 25 },
  ww2: { grenades: 3, fan: 0.44, speedMs: 14, growS: 4, lifeS: 18 },
};
const PITCH = 0.5, FUSE_S = 4, STEP_S = 0.05;
const DRIFT = 0.08, DRIFT_MAX_MS = 0.8;

const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const from = new Vector3(), vel = new Vector3(), at = new Vector3(), way = new Vector3();

export function fireSmoke(c: Core, rt: VehRt): void {
  const { v, def } = rt;
  if (isAir(def)) return;
  if (v.smoke <= 0) { notice(c, v.playerId, 'No smoke left', 'bad'); return; }
  v.smoke--;
  groupPose(v, mountOf(def), 'turret', pose);
  const k = SALVO[def.era];
  for (let i = 0; i < k.grenades; i++) {
    const aim = (i / (k.grenades - 1)) * 2 - 1, yaw = aim * k.fan, speed = k.speedMs * c.rng.range(0.95, 1.05);
    from.set((aim < 0 ? -1 : 1) * def.dims[0] * 0.32, 0.35, 0.3).applyQuaternion(pose.quat).add(pose.pos);
    vel.set(Math.sin(yaw) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(yaw) * Math.cos(PITCH)).applyQuaternion(pose.quat).multiplyScalar(speed).add(v.vel);
    const start = v3(from), leaves = v3(vel), flight = fly(c, from, vel, at);
    const cloud: SmokeCloud = { id: c.nextId++, pos: at.clone(), radius: c.rng.range(8, 9.5), bornAt: c.world.time + flight, lifeS: k.lifeS, growS: k.growS, drift: [0, 0, 0] };
    cloud.pos.y = Math.max(floor(c, at.x, at.z, at.y) + 3, at.y);
    cloud.drift = driftOf(c, cloud);
    c.world.smokes.push(cloud);
    emit(c, { t: 'smoke', cloud, from: start, vel: leaves, vehicleId: v.id });
  }
}
const floor = (c: Core, x: number, z: number, y: number) => Math.max(c.map.height(x, z, y + 1), c.map.waterLevel);
function fly(c: Core, start: Vector3, speed: Vector3, out: Vector3): number {
  out.copy(start);
  for (let t = 0; t < FUSE_S; t += STEP_S) {
    way.copy(speed).setY(speed.y - 9.81 * (t + STEP_S / 2)).multiplyScalar(STEP_S);
    const len = way.length();
    way.divideScalar(len);
    const ground = c.map.raycastTerrain(out, way, len), prop = c.map.raycastProps(out, way, ground < 0 ? len : ground, c.world.destroyed, true), hit = prop ? prop.dist : ground;
    if (hit >= 0) { out.addScaledVector(way, hit); return t + (hit / len) * STEP_S; }
    out.addScaledVector(way, len);
    if (out.y < c.map.waterLevel) return t + STEP_S;
  }
  return FUSE_S;
}
function driftOf(c: Core, s: SmokeCloud): V3 {
  const [wx, wz] = c.world.weather.wind, k = Math.min(DRIFT, DRIFT_MAX_MS / (Math.hypot(wx, wz) || 1)), x = wx * k, z = wz * k;
  const climb = floor(c, s.pos.x + x * s.lifeS, s.pos.z + z * s.lifeS, s.pos.y + 3) - floor(c, s.pos.x, s.pos.z, s.pos.y);
  return [x, clamp(climb / s.lifeS, -0.3, 0.3), z];
}
