import { Quaternion, Vector3 } from 'three';
import type { BattleMap, MapProp, PropHit } from '../../src/world/types.ts';
import type { SurfaceKind } from '../../src/core/types/events.ts';
import type { VehicleDef } from '../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { fitness, freshParts, type Fitness } from '../../src/battle/damage/index.ts';

export type HeightFn = (x: number, z: number) => number;
export interface TestMapOptions { height?: HeightFn; surface?: SurfaceKind; water?: number; props?: MapProp[]; }
const FAR_AWAY: BattleMap['spawns']['blue'] = { ground: [], air: { x: 0, z: 9e5, alt: 1000, yaw: 0 }, airfield: { x: 0, z: 9e5, yaw: 0, length: 1000 } };
export function testMap(o: TestMapOptions = {}): BattleMap {
  const height = o.height ?? (() => 0), props = o.props ?? [];
  return {
    id: 'valley', climate: 'temperate', seed: 1, airHalf: 1e6, groundHalf: 1e6, waterLevel: o.water ?? -1e4, zones: [], props, height,
    spawns: { blue: FAR_AWAY, red: FAR_AWAY },
    normal: (x, z, out) => out.set(height(x - 0.5, z) - height(x + 0.5, z), 1, height(x, z - 0.5) - height(x, z + 0.5)).normalize(),
    surface: () => o.surface ?? 'grass',
    raycastTerrain: () => -1, raycastProps: (from, dir, max, destroyed) => {
      let best: PropHit | null = null;
      for (const p of props) {
        if (destroyed.has(p.id)) continue;
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = from.x - p.x, dz = from.z - p.z;
        const at = [dx * c - dz * s, from.y - p.y - p.half[1], dx * s + dz * c], way = [dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c];
        let lo = 0, hi: number = best?.dist ?? max;
        for (let i = 0; i < 3; i++) {
          if (Math.abs(way[i]) < 1e-9) { if (Math.abs(at[i]) > p.half[i]) hi = -1; continue; }
          const a = (-p.half[i] - at[i]) / way[i], b = (p.half[i] - at[i]) / way[i];
          lo = Math.max(lo, Math.min(a, b));
          hi = Math.min(hi, Math.max(a, b));
        }
        if (lo <= hi) best = { dist: lo, out: hi, prop: p, normal: [-dir.x, -dir.y, -dir.z] };
      }
      return best;
    }, visible: () => true,
    queryProps: (x, z, r, out) => {
      out.length = 0;
      for (const p of props) if (Math.hypot(p.x - x, p.z - z) < r + Math.hypot(p.half[0], p.half[2])) out.push(p);
      return out;
    },
    applyCrater: () => {}, findPath: () => [], open: () => true,
  };
}
let ids = 1;
export function makeVehicle(def: VehicleDef, o: { x?: number; y?: number; z?: number; yaw?: number; speed?: number } = {}): VehicleState {
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), o.yaw ?? 0);
  return {
    id: ids++, defId: def.id, playerId: 'p', name: 'p', bot: true, team: 'blue', alive: true, bornAt: 0, diedAt: 0, deathCause: null,
    pos: new Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), quat, vel: new Vector3(0, 0, o.speed ?? 0).applyQuaternion(quat), angVel: new Vector3(),
    turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0.2, gear: 1, grounded: true, spread: 0.5, throttle: 1, afterburner: false, gLoad: 1, aoa: 0,
    stick: new Vector3(), gearDown: false, gEffect: 0, flares: 0, weapons: [], activeWeapon: 0, ...freshParts(def), fire: 0,
    ...(def.kind === 'air' && def.flaps ? { flaps: 0, flapsSet: 0 as const } : {}), repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 0, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
}
export const FIT: Fitness = { drive: 1, steer: 1, traverse: 1, elevate: 1, reload: 1, aim: 1, canFire: true, canMove: true, canSee: true };
export const healthy = (v: VehicleState, def: VehicleDef): Fitness => fitness(v, def);
export const finite = (v: VehicleState): boolean =>
  [...v.pos.toArray(), ...v.quat.toArray(), ...v.vel.toArray(), ...v.angVel.toArray(), v.turretYaw, v.gunPitch, v.spread, v.rpm, v.gear, v.trackL, v.trackR, v.gLoad, v.aoa, v.gEffect, v.throttle, ...v.stick.toArray()].every(Number.isFinite);
export const tiltOf = (v: VehicleState): number => Math.acos(Math.min(1, new Vector3(0, 1, 0).applyQuaternion(v.quat).y));
export const noseOf = (v: VehicleState): Vector3 => new Vector3(0, 0, 1).applyQuaternion(v.quat);
export const headingOf = (v: VehicleState): number => { const f = noseOf(v); return Math.atan2(f.x, f.z); };
