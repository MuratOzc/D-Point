import { Vector3, type PerspectiveCamera } from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { sweepVehicle } from '../../battle/damage/index.ts';
import type { GameSession } from '../../battle/session.ts';
import type { ScreenPoint } from '../hud/frame.ts';

const end = new Vector3(), seen = new Vector3();

export function rayHit(s: GameSession, from: Vector3, dir: Vector3, max: number, ignore: number) {
  let best = s.map.raycastTerrain(from, dir, max), veh: VehicleState | null = null;
  const p = s.map.raycastProps(from, dir, best < 0 ? max : best, s.world.destroyed, true);
  if (p) best = p.dist;
  const to = end.copy(from).addScaledVector(dir, best < 0 ? max : best);
  for (const v of s.world.vehicles.values()) {
    if (v.id === ignore) continue;
    const t = sweepVehicle(v, getDef(v.defId), from, to);
    if (t >= 0 && (best < 0 || t < best)) { best = t; veh = v; }
  }
  return { dist: best, vehicle: veh };
}
export function onScreen(p: Vector3, camera: PerspectiveCamera): ScreenPoint {
  seen.copy(p).project(camera);
  const k = seen.z < 1 ? 0.5 : -50;
  return { x: (seen.x * k + 0.5) * innerWidth, y: (-seen.y * k + 0.5) * innerHeight, visible: seen.z < 1 && Math.abs(seen.x) < 1.2 && Math.abs(seen.y) < 1.2 };
}
