import { DEG } from '../../core/math.ts';
import type { QualityTier } from '../gpu/quality.ts';

const PLAIN = Math.tan(31 * DEG), EAGER: Partial<Record<QualityTier, number>> = { medium: 0.6 };
/** What a metre of distance counts for the detail of the scenery, less than 1 in a sight. */
export function farness(fov: number, tier: QualityTier): number {
  const z = Math.tan((fov * DEG) / 2) / PLAIN;
  return z < 1 ? z ** (EAGER[tier] ?? 1) : z;
}
