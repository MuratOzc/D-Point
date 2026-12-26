import { Vector3 } from 'three';
import { DEG, G, approach, clamp, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { Flight } from './instructor.ts';
import { health, type AirSpec } from './spec.ts';
import type { AirMem } from './state.ts';

const n = new Vector3(), p = new Vector3(), t = new Vector3(), s = new Vector3();
const STRUT = 100, SAG = G / STRUT;
const REST = 10.5 * DEG;

export interface Touch { crashed: boolean; load: number; }
const touch: Touch = { crashed: false, load: 0 };

export const gearUsable = (v: VehicleState, spec: AirSpec, m: AirMem): boolean => !m.belly && m.gear > 0.92 && spec.parts.gear.every((i) => health(v, i) > 0);
export const groundPitch = (spec: AirSpec): number => (spec.taildragger ? REST : 0);

export function groundContact(v: VehicleState, def: AirDef, spec: AirSpec, m: AirMem, input: ControlInput, map: BattleMap, f: Flight, authority: number, h: number): Touch {
  touch.crashed = false;
  touch.load = 0;
  const wheels = gearUsable(v, spec, m), reach = wheels ? def.gearHeight : spec.belly, floor = map.height(v.pos.x, v.pos.z);
  const clear = v.pos.y - floor - reach;
  if (clear > SAG) { m.onGround = false; return touch; }
  map.normal(v.pos.x, v.pos.z, n);
  const vn = v.vel.dot(n), wet = v.pos.y - reach < map.waterLevel || map.surface(v.pos.x, v.pos.z) === 'water';
  const pitch = Math.asin(clamp(f.F.dot(n), -1, 1)), roll = Math.asin(clamp(f.L.dot(n), -1, 1));
  if (!m.onGround) {
    const sinkOk = -vn < (wheels ? spec.sink : 3.4), level = Math.abs(roll) < (wheels ? 15 : 11) * DEG && f.U.dot(n) > 0;
    const attitude = pitch > (wheels ? -6 : -4) * DEG && pitch < 20 * DEG;
    if (wet || !sinkOk || !level || !attitude || n.y < 0.972 || f.speed > f.stallMs * (wheels ? 2.6 : 2.2)) { touch.crashed = true; return touch; }
    m.onGround = true;
    if (!wheels) m.belly = true;
  } else if (wet || -vn > spec.sink * 1.6 || clear < -1.6 || Math.abs(roll) > 32 * DEG || n.y < 0.9) { touch.crashed = true; return touch; }

  const strut = clamp((SAG - clear) * STRUT * (wheels ? 1 : 3) - vn * (wheels ? 11 : 24), 0, 9 * G), load = Math.min(1, strut / G);
  touch.load = load;
  v.vel.addScaledVector(n, strut * h);
  if (clear < -0.35) v.pos.y += (-0.35 - clear) * Math.min(1, 12 * h);

  t.copy(f.F).addScaledVector(n, -f.F.dot(n)).normalize();
  s.crossVectors(n, t);
  const u = v.vel.dot(t), side = v.vel.dot(s), soft = map.surface(v.pos.x, v.pos.z) === 'road' ? 0 : 1;
  const braking = input.brake || v.throttle < 0.03;
  const mu = wheels ? 0.022 + 0.022 * soft + (braking ? (Math.abs(u) < 1 ? 0.6 : 0.36) : 0) : 0.42 + 0.06 * soft;
  const u1 = approach(u, 0, mu * strut * h), side1 = approach(side, 0, (wheels ? 0.75 : 0.45) * strut * h);
  v.vel.addScaledVector(t, u1 - u).addScaledVector(s, side1 - side);

  const w = v.angVel, V = Math.abs(u1), taxi = wheels && V > 0.4 && authority > 0.05;
  const max = Math.min(0.42, 3.2 / Math.max(V, 1));
  const err = wrapPi(Math.atan2(input.aim.x, input.aim.z) - Math.atan2(f.F.x, f.F.z));
  const steer = taxi ? clamp(input.yaw ? -input.yaw * max : Math.abs(err) < 2.6 ? err * 0.9 : Math.sign(err) * max, -max, max) * Math.min(1, V / 2) : 0;
  w.y += (steer - w.y) * Math.min(1, 5 * load * h);
  w.z += (roll * -26 - w.z * 8) * load * h;
  if (wheels) {
    const lo = spec.taildragger ? -1 * DEG : 0, hi = spec.taildragger ? REST : 13 * DEG;
    let acc = spec.taildragger ? 0.45 : -0.4;
    if (pitch < lo) acc += (lo - pitch) * 60 + w.x * 11;
    if (pitch > hi) acc += (hi - pitch) * 60 + w.x * 11;
    w.x -= (acc - w.x * -1.2) * load * h;
  } else w.x -= ((1 * DEG - pitch) * 30 + w.x * 9) * load * h;
  return touch;
}

const NONE: ReadonlySet<number> = new Set(), from = new Vector3(), along = new Vector3();
export function strikes(v: VehicleState, def: AirDef, spec: AirSpec, m: AirMem, map: BattleMap, f: Flight, destroyed: ReadonlySet<number> | undefined, dt: number): boolean {
  if (f.agl > def.wingSpan * 0.6 + 45) return false;
  const half = def.wingSpan / 2, slack = m.onGround ? 0.9 : 0.1;
  const points: readonly (readonly [number, number])[] = [[half * 0.95, 0], [-half * 0.95, 0], [0, def.dims[2] * 0.45], [0, -def.dims[2] * 0.42], [0, 0]];
  const meets = (dist: number): boolean => { const hit = dist > 1e-4 && map.raycastProps(from, along.divideScalar(dist), dist, destroyed ?? NONE); return !!hit && !hit.prop.deck; };
  for (const [x, z] of points) {
    p.copy(v.pos).addScaledVector(f.L, x).addScaledVector(f.F, z);
    if (p.y < map.height(p.x, p.z) - (z < 0 ? Math.max(slack, def.dims[2] * 0.15) : slack) || (!m.onGround && p.y - spec.belly * 0.4 < map.waterLevel)) return true;
    from.copy(p).addScaledVector(v.vel, -dt);
    if (meets(along.copy(p).sub(from).length())) return true;
    from.copy(v.pos);
    if ((x || z) && meets(along.copy(p).sub(from).length())) return true;
  }
  return false;
}
