import { Vector3 } from 'three';
import type { BattleMap, MapProp } from '../src/world/types.ts';
import type { PlayerState, VehicleState, WorldState } from '../src/core/types/state.ts';
import { getDef } from '../src/content/index.ts';

const NEAR_M = 400, AIR_M = 8000, SPAWN_M = 500, AHEAD_S = 2, EYE_M = 10, TOP_M = 1.5, ORBIT_M = 110;
const LEAN_M = 11, HULL_M = 6, WALL_M = 2;
const eyes = [new Vector3(), new Vector3(), new Vector3()], marks = [new Vector3(), new Vector3(), new Vector3()];
const open = new Map<number, number>(), PAIR = 2 ** 24;
const eye = new Vector3(), top = new Vector3(), dir = new Vector3(), at = new Vector3();

function clear(map: BattleMap, a: Vector3, b: Vector3) {
  const l = dir.copy(b).sub(a).length();
  return l < 1 || map.raycastTerrain(a, dir.divideScalar(l), l) < 0;
}
const isWall = (p: MapProp) => p.kind === 'bunker' || (p.part !== undefined && p.kind !== 'glass_cell');
function walled(world: WorldState, map: BattleMap, a: Vector3, b: Vector3) {
  let left = dir.copy(b).sub(a).length(), walls = 0;
  dir.divideScalar(left);
  at.copy(a);
  for (let i = 0; i < 12 && left > WALL_M; i++) {
    const hit = map.raycastProps(at, dir, left, world.destroyed, true);
    if (!hit) return false;
    if (isWall(hit.prop) && ++walls === 2) return true;
    at.addScaledVector(dir, hit.dist + WALL_M);
    left -= hit.dist + WALL_M;
  }
  return false;
}
function soon(map: BattleMap, v: VehicleState, up: number, out: Vector3) {
  out.copy(v.pos).addScaledVector(v.vel, AHEAD_S);
  out.y = Math.max(out.y, map.height(out.x, out.z)) + up;
  return out;
}
function spread(centre: Vector3, sx: number, sz: number, m: number, out: Vector3[]) {
  out[0].set(centre.x + sx * m, centre.y, centre.z + sz * m);
  out[1].set(centre.x - sx * m, centre.y, centre.z - sz * m);
}
const flying = (v: VehicleState) => getDef(v.defId).kind === 'air' && !(v.alive && v.grounded);

export function mayShow(world: WorldState, map: BattleMap, p: PlayerState, me: VehicleState | undefined, v: VehicleState): boolean {
  if (!v.alive || v.team === p.team || (v.loudUntil ?? 0) > world.time || flying(v) || (me && flying(me))) return true;
  if (map.spawns[p.team].ground.some((s) => Math.hypot(v.pos.x - s.x, v.pos.z - s.z) < SPAWN_M)) return true;
  return inView(world, map, me, v);
}
export function wouldMiss(world: WorldState, map: BattleMap, me: VehicleState, v: VehicleState): boolean {
  return flying(v) || flying(me) ? Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z) < AIR_M : inView(world, map, me, v);
}
function inView(world: WorldState, map: BattleMap, me: VehicleState | undefined, v: VehicleState) {
  const up = getDef(v.defId).dims[1] + TOP_M;
  top.copy(v.pos).setY(v.pos.y + up);
  soon(map, v, up, marks[2]);
  if (!me) {
    const z = map.zones[1] ?? { x: 0, z: 0 };
    eye.set(z.x, map.height(z.x, z.z) + ORBIT_M, z.z);
    return clear(map, eye, top) || clear(map, eye, marks[2]);
  }
  const dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z, far = Math.hypot(dx, dz);
  if (far < NEAR_M) return true;
  eye.copy(me.pos).setY(me.pos.y + EYE_M);
  soon(map, me, EYE_M, eyes[2]);
  if (!clear(map, eye, top) && !clear(map, eye, marks[2]) && !clear(map, eyes[2], marks[2])) return false;
  if (!map.buildings?.length) return true;
  spread(eye, -dz / far, dx / far, LEAN_M, eyes);
  spread(top, -dz / far, dx / far, HULL_M, marks);
  const pair = me.id * PAIR + v.id, last = open.get(pair) ?? 0;
  for (let n = 0; n < 9; n++) {
    const k = (last + n) % 9;
    if (walled(world, map, eyes[(k / 3) | 0]!, marks[k % 3]!)) continue;
    if (n) { if (open.size > 5000) open.clear(); open.set(pair, k); }
    return true;
  }
  return false;
}
