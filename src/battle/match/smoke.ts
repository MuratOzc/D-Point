import type { Vector3 } from 'three';
import { clamp, smooth } from '../../core/math.ts';
import type { SmokeCloud, WorldState } from '../../core/types/state.ts';

export function smokeRadius(s: SmokeCloud, time: number): number {
  const age = time - s.bornAt;
  if (age < 0 || age > s.lifeS) return 0;
  return s.radius * (0.35 + 0.65 * smooth(0, 1.4, age)) * (1 - 0.7 * smooth(s.lifeS - 5, s.lifeS, age));
}
export function smokeBlocks(world: WorldState, from: Vector3, to: Vector3): boolean {
  if (!world.smokes.length) return false;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l2 = dx * dx + dy * dy + dz * dz || 1;
  for (const s of world.smokes) {
    const r = smokeRadius(s, world.time) * 0.88;
    if (r <= 0) continue;
    const t = clamp(((s.pos.x - from.x) * dx + (s.pos.y - from.y) * dy + (s.pos.z - from.z) * dz) / l2, 0, 1);
    const x = from.x + dx * t - s.pos.x, y = from.y + dy * t - s.pos.y, z = from.z + dz * t - s.pos.z;
    if (x * x + y * y + z * z < r * r) return true;
  }
  return false;
}
