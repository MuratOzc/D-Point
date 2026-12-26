import { Quaternion, Vector3 } from 'three';
import { G, approach, clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { HeliMem } from './heli.ts';
import type { RotorSpec } from './rotor.ts';
import { health } from './spec.ts';

const n = new Vector3(), p = new Vector3(), arm = new Vector3(), at = new Vector3(), dir = new Vector3(), t = new Vector3(), s = new Vector3(), push = new Vector3();
const dq = new Quaternion();
const STIFF = 90, DAMP = 11, HARD = 6, HULL = 9, FATAL = 11.5, NONE: ReadonlySet<number> = new Set();
const TURN = { x: 5.3, y: 5, z: 2.4 };
const touch = { crashed: false };

export function standOn(v: VehicleState, def: AirDef, spec: RotorSpec, m: HeliMem, input: ControlInput, map: BattleMap, U: Vector3, h: number, w: Vector3): { crashed: boolean } {
  touch.crashed = false;
  const r = def.rotor!, floor = map.height(v.pos.x, v.pos.z, v.pos.y);
  if (v.pos.y - floor > def.gearHeight + def.dims[2] * 0.6) { m.load = 0; return touch; }
  map.normal(v.pos.x, v.pos.z, n, v.pos.y);
  w.set(0, 0, 0);
  push.set(0, 0, 0);
  const [main, tail] = r.wheels, back = main[2] / (main[2] - tail[2]);
  let sum = 0;
  const press = (x: number, y: number, z: number, share: number, wheel: boolean) => {
    arm.set(x, y, z).applyQuaternion(v.quat);
    p.copy(arm).add(v.pos);
    const deep = (map.height(p.x, p.z, v.pos.y) - p.y) * n.y;
    if (deep <= 0) return;
    if (p.y < map.waterLevel - 0.3) { touch.crashed = true; return; }
    t.set(v.angVel.x, v.angVel.y, v.angVel.z).applyQuaternion(v.quat).cross(arm).add(v.vel);
    const into = -t.dot(n);
    if (into > (wheel ? FATAL : HULL)) { touch.crashed = true; return; }
    if (wheel && into > HARD) for (const i of spec.gear) v.modules[i].hp = 0;
    const force = clamp(deep * STIFF + into * DAMP, 0, 60) * share;
    sum += force;
    push.addScaledVector(n, force);
    at.copy(arm).cross(t.copy(n).multiplyScalar(force));
    w.add(at);
  };
  const sag = spec.gear.some((i) => health(v, i) <= 0) ? 0.45 : 0;
  press(main[0], main[1] + sag, main[2], (1 - back) / 2, true);
  press(-main[0], main[1] + sag, main[2], (1 - back) / 2, true);
  press(tail[0], tail[1], tail[2], back, true);
  for (const [x, y, z] of r.hull) { press(x, y, z, 0.3, false); if (x) press(-x, y, z, 0.3, false); }
  m.load = Math.min(1, sum / G);
  if (touch.crashed || sum <= 0) return touch;
  if (U.dot(n) < 0.6 && v.vel.length() < 3) { touch.crashed = true; return touch; }
  v.vel.addScaledVector(push, h);
  w.applyQuaternion(dq.copy(v.quat).invert());
  v.angVel.x += (w.x / TURN.x) * h;
  v.angVel.y += (w.y / TURN.y) * h;
  v.angVel.z += (w.z / TURN.z) * h;
  t.set(0, 0, 1).applyQuaternion(v.quat);
  t.addScaledVector(n, -t.dot(n)).normalize();
  s.crossVectors(n, t);
  const u = v.vel.dot(t), side = v.vel.dot(s), free = input.pitch !== 0 && !input.brake, mu = free ? 0.02 : 0.32;
  v.vel.addScaledVector(t, approach(u, 0, mu * sum * h) - u).addScaledVector(s, approach(side, 0, 0.7 * sum * h) - side);
  v.angVel.y -= v.angVel.y * Math.min(1, 5 * m.load * h);
  if (free && Math.abs(u) > 0.3) v.angVel.y += (clamp(Math.asin(clamp(dir.copy(input.aim).setY(0).normalize().dot(s), -1, 1)), -0.5, 0.5) * Math.min(1, Math.abs(u) / 2) - v.angVel.y) * Math.min(1, 6 * h);
  return touch;
}

export function bladesMeet(v: VehicleState, def: AirDef, map: BattleMap, destroyed?: ReadonlySet<number>): boolean {
  const r = def.rotor!, floor = map.height(v.pos.x, v.pos.z, v.pos.y);
  if (v.pos.y - floor > 70) return false;
  const discs = r.coaxial ? [r.hub[1], r.hub[1] + r.coaxial] : [r.hub[1]], seed = turnOf(v);
  for (const y of discs) for (let k = 0; k < 4; k++) {
    const a = seed + (k * Math.PI) / 2;
    dir.set(Math.sin(a), 0, Math.cos(a)).applyQuaternion(v.quat);
    p.set(r.hub[0], y, r.hub[2]).applyQuaternion(v.quat).add(v.pos);
    at.copy(p).addScaledVector(dir, r.radius);
    if (at.y < map.height(at.x, at.z, v.pos.y) - 0.05) return true;
    if (map.raycastProps(p, dir, r.radius, destroyed ?? NONE, true)) return true;
  }
  return false;
}
/** From the place alone, so that the server asks the same question as the player's own computer. */
const turnOf = (v: VehicleState) => (Math.abs(Math.sin(v.pos.x * 12.9898 + v.pos.z * 78.233 + v.pos.y * 37.719) * 43758.5453) % 1) * (Math.PI / 2);

const from = new Vector3(), way = new Vector3();
export function bodyMeets(v: VehicleState, def: AirDef, map: BattleMap, destroyed: ReadonlySet<number> | undefined, dt: number): boolean {
  if (v.vel.lengthSq() < 9) return false;
  if (v.pos.y - 1 < map.waterLevel && map.surface(v.pos.x, v.pos.z, v.pos.y) === 'water') return true;
  const l = def.dims[2] / 2, points: V3[] = [[0, 0, l * 0.62], [0, 0, 0], [0, 0.2, -l * 1.1]];
  for (const [x, y, z] of points) {
    from.set(x, y, z).applyQuaternion(v.quat).add(v.pos);
    way.copy(v.vel);
    const far = v.vel.length() * dt;
    from.addScaledVector(v.vel, -dt);
    const hit = map.raycastProps(from, way.normalize(), far, destroyed ?? NONE, true);
    if (hit && !hit.prop.deck) return true;
  }
  return false;
}
