import { clamp, smooth } from '../../core/math.ts';
import type { Climate } from '../../core/types/ids.ts';
import type { WeatherNow } from '../../core/types/weather.ts';

const GROUND: Record<Climate, number> = { snow: 0.95, arid: 0.85, coastal: 0.5, temperate: 0.22 };
export function glare(w: WeatherNow, climate: Climate): number {
  const day = smooth(-5, 14, w.sunElevDeg), white = Math.max(GROUND[climate], w.cover * 0.95, w.fog * 0.85, w.snow * 0.9, w.dust * 0.8);
  return clamp(white * (1 - 0.45 * Math.max(w.storm * 0.8, w.rain) * (1 - w.cover)) * day, 0, 1);
}
