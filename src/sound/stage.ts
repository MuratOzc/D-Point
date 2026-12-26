import type { Team } from '../core/types/ids.ts';
import type { VehicleState, WorldState } from '../core/types/state.ts';
import type { Bank } from './bank.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { fall, haze, thin, type Ear, type Point, type Travel } from './ear.ts';
import type { Loops } from './loops.ts';
import type { Bus, Cabin, Mixer } from './mixer.ts';
import type { Play, Voices } from './voices.ts';

export interface Stage {
  bank: Bank; mix: Mixer; voices: Voices; loops: Loops; ear: Ear; travel: Travel;
  now: number;
  dt: number;
  world: WorldState;
  own: VehicleState | null;
  ownId: number | null;
  me: string | null;
  team: Team | null;
  cabin: Cabin;
}
export const vary = (k: number): number => 1 + (Math.random() * 2 - 1) * k;

export interface Emit extends Omit<Play, 'lufs' | 'at' | 'pos'> {
  lufs: number;
  ref: number;
  exp: number;
  reach: number;
}
const LOST = -64;
export const level = (e: Emit, d: number): number => e.lufs - fall(d, e.ref, e.exp) - thin(d, e.reach);
export function emit(s: Stage, at: Point, e: Emit): void {
  if (level(e, s.ear.dist(at) * 0.8) > LOST) s.travel.send(at, s.now, (d, when) => place(s, at, d, when, e));
}
export function place(s: Stage, at: Point, d: number, when: number, e: Emit): void {
  const lufs = level(e, d);
  if (lufs < LOST) return;
  const shade = s.ear.shade(at);
  s.voices.play({
    ...e, at: when, pos: at, lufs: lufs - 7 * shade,
    lp: Math.min(e.lp ?? 22000, haze(d) * (1 - 0.7 * shade)), echo: e.echo === undefined ? undefined : e.echo + Math.min(8, d / 60) + 3 * shade, rate: e.rate ?? vary(0.03),
  });
}
export function felt(s: Stage, own: boolean, at: Point, e: Emit): void {
  emit(s, at, e);
  if (own && inside(s)) s.voices.play({ name: e.name, lufs: e.lufs - 3, bus: 'crew', lp: 1500, rate: e.rate, prio: e.prio });
}
export function layered(s: Stage, at: Point, near: Emit, far: SoundName, from = 220, to = 850): void {
  if (level(near, s.ear.dist(at) * 0.8) < LOST) return;
  s.travel.send(at, s.now, (d, when) => {
    const t = Math.min(1, Math.max(0, (d - from) / (to - from)));
    if (t < 1) place(s, at, d, when, { ...near, lufs: near.lufs + 20 * Math.log10(Math.cos((t * Math.PI) / 2) + 1e-3) });
    if (t > 0) place(s, at, d, when, { ...near, name: far, lufs: near.lufs + 20 * Math.log10(Math.sin((t * Math.PI) / 2)), lp: undefined, rate: vary(0.06), echo: -10, prio: near.prio });
  });
}
export const inside = (s: Stage): boolean => s.cabin !== 'open';
export type { Bus };
