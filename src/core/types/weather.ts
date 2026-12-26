import type { Climate } from './ids.ts';

export type WeatherKind = 'clear' | 'fair' | 'overcast' | 'rain' | 'storm' | 'fog' | 'snow' | 'blizzard' | 'dust';
export interface WeatherNow {
  kind: WeatherKind;
  hour: number;
  sunElevDeg: number;
  sunAzimDeg: number;
  fog: number;
  clouds: number;
  storm: number;
  rain: number;
  snow: number;
  dust: number;
  wet: number;
  puddles: number;
  cover: number;
  lightning: number;
  /** m/s at the ground, gusts included; blows towards (x, z). */
  wind: [number, number];
  /** Metres the air has moved since the battle began. Animate with this: time * wind jumps whenever the wind changes. */
  drift: [number, number];
  front: number;
  age: number;
}
export interface WeatherKey { t: number; clouds: number; storm: number; rain: number; snow: number; fog: number; dust: number; lightning: number; wind: number; dirDeg: number; }
export interface WeatherPlan {
  name: string;
  climate: Climate;
  seed: number;
  start: number;
  hours: [from: number, to: number];
  lengthS: number;
  ground: [wet: number, puddles: number, cover: number];
  wallAt: number | null;
  keys: WeatherKey[];
}
