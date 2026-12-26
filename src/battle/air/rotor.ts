import { clamp, lerp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { G } from '../../core/math.ts';

type Rotor = NonNullable<AirDef['rotor']>;
export interface RotorSpec {
  weight: number;
  area: number;
  tip: number;
  solidity: number;
  spin: number;
  drag: number;
  power: number;
  hub: number;
  engines: number[];
  rotors: number[];
  tail: number;
  gear: number[];
}
const cache = new WeakMap<AirDef, RotorSpec>();
const SLOPE = 5.7, KAPPA = 1.15, BLADE_CD = 0.011, STALL = 0.145;

export function rotorSpec(def: AirDef): RotorSpec {
  const hit = cache.get(def);
  if (hit) return hit;
  const r = def.rotor as Rotor, find = (t: string) => def.modules.flatMap((m, i) => (m.type === t ? [i] : []));
  const area = Math.PI * r.radius ** 2, turn = (r.rpm * Math.PI) / 30, tip = turn * r.radius, solidity = (r.blades * r.chord * (r.coaxial ? 2 : 1)) / (Math.PI * r.radius);
  const spec: RotorSpec = {
    weight: def.massKg * G, area, tip, solidity, spin: r.inertia * turn * turn, drag: (1.225 * area * tip ** 3 * solidity * BLADE_CD) / 8, power: r.powerW,
    hub: r.hub[1] + (r.coaxial ?? 0) / 2, engines: find('engine'), rotors: find('rotor'), tail: find('tail_rotor')[0] ?? -1, gear: find('gear'),
  };
  cache.set(def, spec);
  return spec;
}

export interface Air { rho: number; along: number; through: number; over: number; }
export interface Disc { thrust: number; power: number; inflow: number; ring: number; }

const settle = (x: number) => (x >= 0 ? -x / 2 + Math.sqrt((x * x) / 4 + 1) : x > -2 ? 1 + x * (-1.125 + x * (-1.372 + x * (-1.718 - 0.655 * x))) : -x / 2 - Math.sqrt((x * x) / 4 - 1));

export function downwash(s: RotorSpec, radius: number, a: Air, thrust: number): { inflow: number; ring: number } {
  const vh = Math.sqrt(Math.max(thrust, s.weight * 0.05) / (2 * a.rho * s.area)), x = a.through / vh, k = a.along / vh, fast = smooth(0.5, 1.5, k);
  const near = Math.min(0.42, (radius / (4 * Math.max(a.over, radius * 0.4))) ** 2) / (1 + k * k);
  const ring = smooth(-0.45, -0.85, x) * smooth(-2, -1.4, x) * (1 - smooth(0.5, 1.1, k));
  return { inflow: vh * lerp(settle(x), 1, fast) * Math.sqrt(Math.sqrt(k ** 4 / 4 + 1) - (k * k) / 2) * (1 - near), ring };
}
export function disc(s: RotorSpec, a: Air, pitch: number, turns: number, inflow: number, ring: number, whole: number, out: Disc): Disc {
  const tip = Math.max(12, s.tip * turns), mu = Math.min(0.6, a.along / tip), q = a.rho * s.area * tip * tip, most = STALL * s.solidity * (1 - 0.5 * mu);
  const ct = ((s.solidity * SLOPE) / 2) * (pitch * (1 / 3 + (mu * mu) / 2) - (inflow + a.through) / tip / 2);
  out.thrust = q * clamp(ct, -0.3 * most, most) * whole * (1 - 0.35 * ring);
  out.power = out.thrust * (KAPPA * inflow + a.through) + s.drag * (a.rho / 1.225) * turns ** 3 * (1 + 4.65 * mu * mu);
  out.inflow = inflow;
  out.ring = ring;
  return out;
}
export function pitchFor(s: RotorSpec, a: Air, thrust: number, turns: number, inflow: number, whole: number, ring: number): number {
  const tip = Math.max(12, s.tip * turns), mu = Math.min(0.6, a.along / tip), ct = thrust / (a.rho * s.area * tip * tip * Math.max(0.2, whole) * (1 - 0.35 * ring));
  return ((2 * ct) / (s.solidity * SLOPE) + (inflow + a.through) / tip / 2) / (1 / 3 + (mu * mu) / 2);
}
export const mostThrust = (s: RotorSpec, a: Air, turns: number, whole: number): number => {
  const tip = s.tip * turns;
  return a.rho * s.area * tip * tip * STALL * s.solidity * (1 - 0.5 * Math.min(0.6, a.along / Math.max(12, tip))) * whole;
};
export const thrustOn = (s: RotorSpec, a: Air, power: number, inflow: number): number => {
  const mu = Math.min(0.6, a.along / s.tip), left = power - s.drag * (a.rho / 1.225) * (1 + 4.65 * mu * mu), flow = KAPPA * inflow + a.through;
  return flow < 1 ? Infinity : Math.max(0, left / flow);
};
