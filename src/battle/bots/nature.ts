import { Rng } from '../../core/math.ts';

export interface Nature {
  daring: number;
  patience: number;
  cunning: number;
  greed: number;
  loyal: number;
  hand: 1 | -1;
}
const PHASE_S = 170;
export class Mood {
  private readonly seed: number;
  constructor(seed: number) { this.seed = seed; }
  private roll(a: number, b: number, c: number) { const r = new Rng(Math.imul(this.seed + a * 7919 + b * 104729 + c * 1299709 + 11, 0x9e3779b1)); r.next(); return r.next(); }
  way(time: number, site: number, i: number) { return this.roll(1 + Math.floor(time / PHASE_S), site, i); }
  site(time: number, site: number) { return this.roll(Math.floor(time / PHASE_S), site, 97); }
  opening() { return Math.floor(this.roll(0, 0, 53) * 3); }
}
export function natureOf(seed: number): Nature {
  const r = new Rng(Math.imul(seed + 7, 0x85ebca6b));
  r.next();
  const trait = () => r.next();
  return { daring: trait(), patience: trait(), cunning: trait(), greed: trait(), loyal: trait(), hand: r.chance(0.5) ? 1 : -1 };
}
