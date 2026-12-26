import { clamp, damp, smooth } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { Surface } from './spec.ts';
import type { GroundMem } from './state.ts';

export interface Snowcraft extends Surface { edge: number; bite: number; }
const SKI: Record<SurfaceKind, Snowcraft> = {
  snow: { roll: 0.05, rollV: 0.0007, grip: 0.42, turn: 1, edge: 2.3, bite: 4.6 },
  ice: { roll: 0.016, rollV: 0.0002, grip: 0.14, turn: 1, edge: 1.2, bite: 3.2 },
  road: { roll: 0.036, rollV: 0.0005, grip: 0.42, turn: 1, edge: 2.8, bite: 4.4 },
  water: { roll: 0.1, rollV: 0.004, grip: 0.3, turn: 1, edge: 2.4, bite: 3 },
  wood: { roll: 0.085, rollV: 0.001, grip: 0.4, turn: 1, edge: 2.8, bite: 4 },
  glass: { roll: 0.05, rollV: 0.0007, grip: 0.3, turn: 1, edge: 2, bite: 3 },
  grass: { roll: 0.07, rollV: 0.001, grip: 0.45, turn: 1, edge: 3.2, bite: 4 },
  dirt: { roll: 0.052, rollV: 0.0008, grip: 0.46, turn: 1, edge: 3.4, bite: 4 },
  sand: { roll: 0.13, rollV: 0.002, grip: 0.46, turn: 1, edge: 3.4, bite: 3.6 },
  metal: { roll: 0.13, rollV: 0.001, grip: 0.4, turn: 1, edge: 3, bite: 3.6 },
  concrete: { roll: 0.15, rollV: 0.001, grip: 0.45, turn: 1, edge: 3.4, bite: 3.6 },
  brick: { roll: 0.16, rollV: 0.001, grip: 0.45, turn: 1, edge: 3.4, bite: 3.6 },
  rock: { roll: 0.17, rollV: 0.002, grip: 0.45, turn: 1, edge: 3.4, bite: 3.4 },
};
export const underSkis = (kind: SurfaceKind): Snowcraft => SKI[kind] ?? SKI.snow;

const PITCH_MS = 34, DRAG = 1.35;
export const tyreRoll = (on: Surface, speed: number): number => (on.roll > 0.04 ? on.roll * 1.3 + on.rollV * 2.2 * speed : (on.roll + on.rollV * speed) * 0.55);
const IDLE = 0.16, PUSH = 0.7;
export const PARK = 3.6;
export const airDrag = (def: GroundDef, u: number): number => (DRAG * u * u) / (def.massT * 1000);

export const pull = (def: GroundDef, u: number): number => (def.airscrew!.thrustN / (def.massT * 1000)) * clamp(1 - u / PITCH_MS, 0, 1.05) * clamp((1.02 - (u * 3.6) / def.topKmh) / 0.05, 0, 1);

export function airscrew(m: GroundMem, def: GroundDef, u: number, demand: number, load: number, h: number): number {
  m.gear = 0;
  m.shift = 0;
  m.pedal = damp(m.pedal, demand, demand > m.pedal ? 2.4 : 3.6, h);
  const ahead = m.dir > 0;
  m.engine = damp(m.engine, ahead ? IDLE + (0.97 - IDLE) * m.pedal ** 0.7 : IDLE, 2.6, h);
  return m.pedal * (ahead ? pull(def, u) : PUSH + Math.max(0, load));
}

const RADIUS_M = 8.5;
export function skiTurn(on: Snowcraft, steer: number, u: number, side: number): number {
  const slip = Math.atan2(side, Math.max(Math.abs(u), 0.5)), speed = Math.hypot(u, side);
  return u * steer * Math.min(1 / RADIUS_M, on.bite / Math.max(u * u, 1)) + 0.1 * on.edge * slip * (1 + 2.5 * slip * slip) * smooth(1, 5, speed);
}
export const skiHold = (on: Snowcraft, load: number, speed: number, grip: number): number => Math.max(on.edge * load, grip * (1 - smooth(0.4, 2, speed)));
