import { clamp, smooth } from '../core/math.ts';
import type { MapId } from '../core/types/ids.ts';
import type { WeatherNow } from '../core/types/weather.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { fall } from './ear.ts';

export type Bed =
  | 'amb_wind' | 'amb_gale' | 'amb_blizzard' | 'amb_dust' | 'amb_desert' | 'amb_pines' | 'amb_ruins' | 'amb_birds' | 'amb_cicadas' | 'amb_crickets'
  | 'amb_surf' | 'amb_stream' | 'amb_rain' | 'amb_downpour' | 'amb_battle';

export interface Place {
  map: MapId;
  high: number;
  calm: number;
  forest: number;
  water: number;
  flow: number;
  battle: boolean;
}

const OFF = -99;
const at = (lufs: number, share: number) => (share > 0.03 ? lufs + 20 * Math.log10(share) : OFF);
export const windSpeed = (w: WeatherNow): number => Math.hypot(w.wind[0], w.wind[1]);

const BIRDS: Partial<Record<MapId, number>> = { valley: -48, city: -54, coast: -54 };
const CRICKETS: Partial<Record<MapId, number>> = { valley: -50, coast: -49, desert: -51, city: -54 };

export function bedLevels(p: Place, w: WeatherNow): Record<Bed, number> {
  const v = windSpeed(w), low = 1 - p.high, still = 1 - smooth(6, 11, v), dry = 1 - smooth(0.1, 0.4, w.rain);
  const gale = smooth(8, 14, v), white = w.snow * smooth(6, 14, v), sand = w.dust, breeze = Math.cos((gale * Math.PI) / 2);
  const day = smooth(-6, 2, w.sunElevDeg), dawn = w.hour < 10 ? 1 - smooth(8, 20, w.sunElevDeg) : 0, dusk = w.hour > 13 ? 1 - smooth(3, 15, w.sunElevDeg) : 0;
  const pour = smooth(0.55, 0.95, w.rain), shore = fall(Math.max(15, Math.abs(p.water)), 15, 0.75), bank = fall(Math.max(6, Math.abs(p.water)), 6, 0.8);
  return {
    amb_wind: at(-46 + 0.6 * v + 5 * p.high - (p.map === 'desert' ? 6 : 0), breeze),
    amb_gale: at(-41 + 0.5 * (v - 8) - 6 * Math.max(white, sand), gale),
    amb_blizzard: at(-35, white),
    amb_dust: at(-35, sand * (1 - 0.6 * p.high)),
    amb_desert: p.map === 'desert' ? at(-46 + 0.4 * v, breeze * (1 - sand) * low) : OFF,
    amb_pines: at(-46 + 0.7 * v, clamp(p.forest * 1.4, 0, 1) * low),
    amb_ruins: p.map === 'city' ? at(-46 + 0.5 * v, low) : OFF,
    amb_birds: at((BIRDS[p.map] ?? OFF) + 3 * dawn, p.calm * low * day * dry * still * (1 - 0.5 * smooth(0.6, 0.9, w.clouds)) * (1 - 0.6 * dusk)),
    amb_cicadas: p.map === 'coast' ? at(-51, p.calm * low * dry * still * smooth(18, 35, w.sunElevDeg) * (1 - smooth(0.6, 0.9, w.clouds)) * clamp(0.5 + p.forest, 0, 1)) : OFF,
    amb_crickets: at(CRICKETS[p.map] ?? OFF, p.calm * low * dry * still * dusk),
    amb_surf: p.map === 'coast' && Number.isFinite(p.water) ? at(-39 + 0.25 * v - shore, 1 - 0.7 * p.high) : OFF,
    amb_stream: p.map !== 'coast' && p.map !== 'snow' && Number.isFinite(p.water) ? at(-42 - bank, low * (0.25 + 0.75 * smooth(0.05, 0.8, p.flow))) : OFF,
    amb_rain: w.rain > 0.04 ? at(-39.5 + 6 * Math.log10(w.rain) - 6 * p.high, Math.cos((pour * Math.PI) / 2)) : OFF,
    amb_downpour: at(-35 - 6 * p.high, pour),
    amb_battle: p.battle ? -45 - 4 * p.high : -62,
  };
}

export interface Stray { name: SoundName; maps: readonly MapId[]; everyS: number; lufs: number; upM: number; alive: boolean; waterM?: number; }
export const STRAYS: readonly Stray[] = [
  { name: 'det_gull', maps: ['coast'], everyS: 15, lufs: -35, upM: 28, alive: true, waterM: 500 },
  { name: 'det_crow', maps: ['snow', 'valley', 'city'], everyS: 42, lufs: -37, upM: 14, alive: true },
  { name: 'det_ice', maps: ['snow'], everyS: 38, lufs: -35, upM: 0, alive: false, waterM: 60 },
  { name: 'det_creak', maps: ['city', 'coast'], everyS: 32, lufs: -37, upM: 6, alive: false },
  { name: 'det_trickle', maps: ['city'], everyS: 36, lufs: -38, upM: 4, alive: false },
];

const EVERYWHERE = ['amb_wind', 'amb_gale', 'amb_battle'] as const, WET = ['amb_rain', 'amb_downpour', 'rain_hull', 'thunder_near', 'thunder_mid', 'thunder_far'] as const;
export const PLACE_SOUNDS: Record<MapId, readonly SoundName[]> = {
  valley: [...EVERYWHERE, ...WET, 'amb_pines', 'amb_birds', 'amb_crickets', 'amb_stream', 'det_crow'],
  desert: [...EVERYWHERE, ...WET, 'amb_desert', 'amb_dust', 'amb_crickets', 'amb_stream', 'amb_pines'],
  snow: [...EVERYWHERE, 'amb_blizzard', 'amb_pines', 'det_crow', 'det_ice', 'ice_crack', 'ice_break', 'ice_hole'],
  city: [...EVERYWHERE, ...WET, 'amb_ruins', 'amb_birds', 'amb_crickets', 'amb_pines', 'amb_stream', 'det_crow', 'det_creak', 'det_trickle'],
  coast: [...EVERYWHERE, ...WET, 'amb_surf', 'amb_birds', 'amb_cicadas', 'amb_crickets', 'amb_pines', 'det_gull', 'det_creak', 'stone_drag', 'stone_fall'],
};
