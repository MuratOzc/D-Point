import type { Vector3 } from 'three';
import { clamp, smooth } from '../../core/math.ts';
import type { SmokeCloud, WorldState } from '../../core/types/state.ts';

const FADE_S = 5, HIDES = 0.22;
export interface SmokeShape { x: number; y: number; z: number; radius: number; thick: number; }
export const smokeShape = (): SmokeShape => ({ x: 0, y: 0, z: 0, radius: 0, thick: 0 });
/** The one shape of a cloud, for the picture as for every rule of sight. */
export function smokeAt(s: SmokeCloud, time: number, out: SmokeShape): SmokeShape {
  const age = time - s.bornAt, on = age >= 0 && age <= s.lifeS;
  out.x = s.pos.x + s.drift[0] * age;
  out.y = s.pos.y + s.drift[1] * age;
  out.z = s.pos.z + s.drift[2] * age;
  out.radius = on ? s.radius * (0.35 + 0.65 * smooth(0, s.growS, age)) : 0;
  out.thick = on ? Math.min(1, age * 3, (s.lifeS - age) / FADE_S) : 0;
  return out;
}
const shape = smokeShape();
export function smokeBlocks(world: WorldState, from: Vector3, to: Vector3): boolean {
  if (!world.smokes.length) return false;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l2 = dx * dx + dy * dy + dz * dz || 1;
  for (const s of world.smokes) {
    const c = smokeAt(s, world.time, shape), r = c.radius * 0.88;
    if (c.thick < HIDES) continue;
    const t = clamp(((c.x - from.x) * dx + (c.y - from.y) * dy + (c.z - from.z) * dz) / l2, 0, 1);
    const x = from.x + dx * t - c.x, y = from.y + dy * t - c.y, z = from.z + dz * t - c.z;
    if (x * x + y * y + z * z < r * r) return true;
  }
  return false;
}
