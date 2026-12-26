import type { SurfaceKind } from '../core/types/events.ts';

export interface BlastSize {
  fireM: number; columnM: number; dustM: number;
  fireS: number; riseS: number;
}
export function blastSize(tntKg: number, surface: SurfaceKind | 'air' = 'dirt'): BlastSize {
  const c = Math.cbrt(Math.max(tntKg, 0.004)), water = surface === 'water', air = surface === 'air';
  return { fireM: 1.9 * c, columnM: (water ? 15 : air ? 5 : 11) * c, dustM: air ? 4 * c : 9 * c, fireS: 0.35 + 0.42 * c, riseS: 0.9 + 0.75 * c };
}

export interface NukeSize {
  heightM: number; ringM: number; rollM: number;
  shockM: number;
  topM: number; halfM: number;
}
export function nukeAt(t: number): NukeSize {
  const heightM = 120 + 2350 * (1 - Math.exp(-t / 24)) * Math.min(1, 0.35 + t * 0.12), ringM = 940 * (1 - Math.exp(-Math.max(t - 1.6, 0) / 27)), rollM = 235 * (1 - Math.exp(-t * 5)) + 330 * (1 - Math.exp(-t / 24));
  return { heightM, ringM, rollM, shockM: 260 * (1 - Math.exp(-7 * t)) + 350 * t, topM: heightM + rollM * 1.3, halfM: ringM + rollM * 1.3 };
}
export function shockArrival(distM: number): number {
  let t = 0;
  for (let i = 0; i < 6; i++) t += (distM - 260 * (1 - Math.exp(-7 * t)) - 350 * t) / (1820 * Math.exp(-7 * t) + 350);
  return Math.max(0, t);
}
