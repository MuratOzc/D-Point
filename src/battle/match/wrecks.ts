import { Quaternion, Vector3 } from 'three';
import { G, clamp } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { stepHulk } from '../ground/index.ts';
import { knock } from '../ground/ram.ts';
import { insideCell } from './structures.ts';
import { WRECK_CAP, WRECK_S } from './consts.ts';
import { blameOf, isAir, type Core, type VehRt } from './core.ts';
import { explode } from './blast.ts';
import { overrun } from './heavy.ts';

const q = new Quaternion(), at = new Vector3();

export function startWreck(c: Core, rt: VehRt): void {
  const { v, def } = rt;
  if (isAir(def)) {
    if (v.grounded && v.vel.lengthSq() < 9) return;
    const s = v.deathCause === 'breakup' ? 2.4 : 1;
    v.angVel.set(c.rng.range(0.1, 0.5) * s, c.rng.range(-0.4, 0.4) * s, c.rng.range(1, 2.6) * s * (c.rng.chance(0.5) ? 1 : -1));
    v.grounded = false;
  } else v.angVel.set(0, 0, 0);
  let n = 0, oldest: VehRt | null = null;
  for (const o of c.vehs.values()) {
    if (!o.dead || isAir(o.def)) continue;
    n++;
    if (!oldest || o.v.diedAt < oldest.v.diedAt) oldest = o;
  }
  if (n > WRECK_CAP && oldest) removeVehicle(c, oldest.v.id);
}
export function removeVehicle(c: Core, id: number): void {
  const v = c.world.vehicles.get(id);
  if (!v) return;
  const p = c.world.players.get(v.playerId);
  if (p?.vehicleId === id) p.vehicleId = null;
  c.world.vehicles.delete(id);
  c.vehs.delete(id);
}

const BLAST_PAS = 600, FLUNG_MS = 7;
const j = new Vector3(), mid = new Vector3();
export function knockWreck(rt: VehRt, point: Vector3, dir: Vector3, impulse: number): void {
  if (rt.dead && !isAir(rt.def)) knock(rt.v, rt.def, point, j.copy(dir).setLength(impulse));
}
export function blowWrecks(c: Core, centre: Vector3, tntKg: number): void {
  const root = Math.cbrt(tntKg), reach = 9 * root + 2;
  for (const { dead: gone, def, v, radius } of c.vehs.values()) {
    if (!gone || isAir(def) || v.pos.distanceTo(centre) > reach + radius) continue;
    const [w, h, l] = def.dims;
    at.copy(centre).sub(v.pos).applyQuaternion(q.copy(v.quat).invert());
    at.set(clamp(at.x, -w / 2, w / 2), clamp(at.y, 0.3, h), clamp(at.z, -l / 2, l / 2)).applyQuaternion(v.quat).add(v.pos);
    const far = Math.max(at.distanceTo(centre), 0.3 * root + 0.2), face = Math.min(l * h * 0.7, Math.PI * far * far);
    mid.set(0, h / 2, 0).applyQuaternion(v.quat).add(v.pos).sub(centre);
    if (mid.lengthSq() < 1e-4) continue;
    knock(v, def, at, mid.setLength(Math.min((BLAST_PAS * root * root * face) / far, FLUNG_MS * def.massT * 1000)));
  }
}

function* dead(c: Core): Generator<VehicleState> { for (const o of c.vehs.values()) if (o.dead) yield o.v; }
export function stepWreck(c: Core, rt: VehRt, dt: number): void {
  const { v, def } = rt, map = c.map;
  if (c.world.time - v.diedAt > WRECK_S) { removeVehicle(c, v.id); return; }
  if (!isAir(def)) {
    for (const id of stepHulk(v, def, map, c.world.destroyed, dead(c), dt)) overrun(c, rt, id);
    return;
  }
  if (v.grounded) return;
  const sp = v.vel.length();
  v.vel.addScaledVector(v.vel, -0.0016 * sp * dt);
  v.vel.y -= G * dt;
  v.pos.addScaledVector(v.vel, dt);
  q.set((v.angVel.x * dt) / 2, (v.angVel.y * dt) / 2, (v.angVel.z * dt) / 2, 1).normalize();
  v.quat.multiply(q).normalize();
  const ground = Math.max(map.height(v.pos.x, v.pos.z), map.waterLevel);
  if (v.pos.y > ground + 0.6 && !insideCell(map, c.world.destroyed, v.pos)) return;
  at.copy(v.pos).setY(Math.max(v.pos.y, ground + 0.3));
  const wet = ground <= map.waterLevel + 0.01;
  removeVehicle(c, v.id);
  explode(c, at, { tntKg: clamp(def.massKg / 1500, 3, 30), surface: wet ? 'water' : map.surface(at.x, at.z), by: blameOf(v, 'Falling wreck'), shell: null, skip: v.id, dist: 0 });
}
