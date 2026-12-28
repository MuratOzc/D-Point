import { clamp, lerp, smooth } from '../../../core/math.ts';
import type { WeatherNow } from '../../../core/types/weather.ts';
import { extinction } from '../../../world/weather.ts';

export interface Grade { slope: number; power: number; sat: number; warm: number; tint: [number, number, number]; }
export interface Look {
  turbidity: number;
  haze: [number, number]; mist: [number, number];
  deck: number;
  broken: number;
  white: number;
  shafts: number;
  cirrus: number;
  day: number;
  grade: Grade;
}
export const blankLook = (): Look => ({ turbidity: 1, haze: [1e-4, 1e-3], mist: [0, 0.01], deck: 0, broken: 0, white: 0, shafts: 0, cirrus: 0, day: 1, grade: { slope: 1.04, power: 1.24, sat: 1.2, warm: 0, tint: [1, 1, 1] } });

export const brokenClouds = (w: WeatherNow): number => smooth(0.27, 0.4, w.clouds) * (1 - smooth(0.6, 0.8, w.clouds)) * (1 - smooth(0.3, 0.95, w.storm)) * (1 - smooth(0.05, 0.4, Math.max(w.rain, w.snow))) * (1 - smooth(0.4, 0.75, w.fog)) * (1 - smooth(0.05, 0.4, w.dust));
export function lookAt(w: WeatherNow, o: Look): Look {
  const low = 1 - smooth(5, 26, w.sunElevDeg), deck = (o.deck = smooth(0.45, 0.82, w.clouds)), wet = Math.max(w.rain, w.snow), open = 1 - deck;
  const ext = extinction(w), ground = 0.8 * smooth(0.35, 0.8, w.fog) * (1 - smooth(0, 0.3, wet)) * (1 - w.dust);
  o.broken = brokenClouds(w) * smooth(1, 7, w.sunElevDeg);
  o.turbidity = 0.8 + 0.4 * low + 0.7 * smooth(0.2, 0.9, w.fog) + 2.2 * w.dust;
  o.haze[0] = ext * (1 - ground);
  o.haze[1] = 1 / lerp(lerp(800, 600, smooth(0.2, 0.8, w.fog)), 130, smooth(0, 0.6, wet));
  o.mist[0] = ext * ground;
  o.mist[1] = 1 / (45 + 150 * smooth(0.4, 0.95, w.fog));
  o.shafts = open * (0.35 + 0.75 * low) + 0.6 * smooth(0.3, 0.7, w.fog) * open;
  o.white = Math.max(smooth(0.4, 0.8, w.fog) * (1 - w.rain), smooth(0, 0.6, w.snow), smooth(0, 0.2, w.dust));
  o.cirrus = clamp(0.5 + 0.35 * w.storm + 0.25 * low - 0.2 * w.dust, 0, 1);
  const day = (o.day = smooth(2, 16, w.sunElevDeg));
  const g = o.grade, gold = low * open * (1 - w.dust);
  g.slope = 1.03 + 0.02 * open;
  g.power = 1.24 + 0.14 * day + 0.08 * deck * day + 0.06 * smooth(0.4, 1, w.storm) * deck;
  g.sat = lerp(1.24, 1.12, deck) + 0.34 * gold - 0.08 * wet;
  g.warm = 0.012 * open + 0.08 * gold - 0.012 * deck - 0.012 * wet + 0.03 * w.dust;
  g.tint[0] = 1 + 0.05 * gold - 0.015 * deck;
  g.tint[2] = 1 - 0.09 * gold + 0.02 * deck;
  return o;
}
