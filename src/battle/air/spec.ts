import { DEG, G, clamp, lerp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { AIR_TRAITS } from '../../content/traits.ts';

export const RHO0 = 1.225;
export const density = (h: number): number => RHO0 * Math.max(0.2, 1 - 2.2557e-5 * Math.max(0, h)) ** 4.256;
export const soundSpeed = (h: number): number => 340.3 - 0.0041 * Math.min(Math.max(0, h), 11000);

export interface AirSpec {
  weight: number;
  stall: number;
  incidence: number;
  top: number;
  stallMs: number;
  vne: number;
  propV: number;
  lapse: number;
  wave: number;
  supersonic: boolean;
  spool: number;
  pitchW: number;
  yawW: number;
  rollT: number;
  maxP: number;
  maxQ: number;
  maxB: number;
  gPull: number;
  gPush: number;
  gOnset: number;
  rollIn: [number, number];
  taildragger: boolean;
  belly: number;
  sink: number;
  engines: { x: number; module: number }[];
  parts: { wingL: number; wingR: number; tail: number; gear: number[]; fuel: number[]; radiator: number[] };
}
const cache = new WeakMap<AirDef, AirSpec>();

export const waveDrag = (def: AirDef, amp: number, mach: number): number =>
  amp * smooth(def.aero.machCrit - 0.03, def.aero.machCrit + 0.2, mach) * (mach > 1.15 ? 1.15 / mach : 1);
export const jetRam = (mach: number): number => 1 - 0.25 * mach + 0.35 * mach * mach;

export function airSpec(def: AirDef): AirSpec {
  const hit = cache.get(def);
  if (hit) return hit;
  const { aero, thrust } = def, weight = def.massKg * G, prop = thrust.prop, top = AIR_TRAITS[def.id].topSpeed;
  const q = 0.5 * RHO0 * top * top, mach = top / soundSpeed(0), supersonic = !prop && mach > 0.95;
  let wave = supersonic ? 0.04 : lerp(0.11, 0.05, smooth(0.65, 0.9, aero.machCrit));
  const drag = q * def.wingArea * (aero.cd0 + aero.k * (weight / (q * def.wingArea)) ** 2 + (supersonic ? 0 : waveDrag(def, wave, mach)));
  const ratio = clamp(drag / thrust.wet, 0.05, 0.97);
  if (supersonic) wave = clamp((thrust.wet * jetRam(mach) - drag) / (q * def.wingArea * Math.max(0.05, waveDrag(def, 1, mach))), 0.01, 0.12);
  const cruise = prop ? top * 0.78 : def.cls === 'bomber' ? top * 0.65 : Math.min(top * 0.75, def.cornerMs * 1.15), rates = def.rates;
  const find = (t: string) => def.modules.flatMap((m, i) => (m.type === t ? [i] : []));
  const engineMods = find('engine'), span = def.wingSpan, heavy = def.cls === 'bomber';
  let low = 0;
  for (const p of def.plates) for (const c of p.verts) if (Math.abs(c[0]) < def.dims[0] * 0.15) low = Math.min(low, c[1]);
  const spec: AirSpec = {
    weight, stall: aero.clMax / aero.clAlpha, incidence: weight / (0.5 * RHO0 * cruise * cruise * def.wingArea) / aero.clAlpha, top,
    stallMs: Math.sqrt((2 * weight) / (RHO0 * def.wingArea * aero.clMax)), vne: Math.max(def.vne, top * 1.06),
    propV: prop ? top / Math.sqrt(1 / (ratio * ratio) - 1) : 0, lapse: supersonic ? 0 : 1 - ratio, wave, supersonic, spool: prop ? 0.5 : heavy ? 2.4 : 1.5,
    pitchW: clamp(1 + rates.pitchDegS * 0.11, 1.6, 5), yawW: clamp(0.8 + rates.yawDegS * 0.22, 1.1, 3.4), rollT: 0.1 + span / 60,
    maxP: rates.rollDegS * DEG, maxQ: rates.pitchDegS * DEG, maxB: clamp(rates.yawDegS * 0.85, 3, 12) * DEG,
    gPull: def.gLimit[1] * (heavy ? 0.74 : prop ? 0.88 : 0.985), gPush: Math.max(def.gLimit[0] * 0.8, -2.3), gOnset: def.era === 'modern' ? 8 : 5.5,
    rollIn: heavy ? [9, 10] : def.cls === 'attacker' ? [0.75, 1.3] : [0.35, 0.8],
    taildragger: def.tailwheel ?? (prop && def.engines.length === 1), belly: clamp(-low, 0.5, def.gearHeight - 0.35), sink: heavy ? 4.2 : prop ? 5 : 5.5,
    engines: (def.engines.length ? def.engines : [[0, 0, 0] as const]).map((e) => {
      let best = -1;
      for (const i of engineMods) if (best < 0 || Math.abs(def.modules[i].center[0] - e[0]) < Math.abs(def.modules[best].center[0] - e[0])) best = i;
      return { x: e[0], module: best };
    }),
    parts: { wingL: find('wing_l')[0] ?? -1, wingR: find('wing_r')[0] ?? -1, tail: find('tail')[0] ?? -1, gear: find('gear'), fuel: find('fuel'), radiator: find('radiator') },
  };
  cache.set(def, spec);
  return spec;
}

export const health = (v: VehicleState, i: number): number => {
  const m = i < 0 ? undefined : v.modules[i];
  return m ? clamp(m.hp / m.max, 0, 1) : 1;
};

export function liftShape(x: number): number {
  const a = Math.abs(x), s = Math.sign(x);
  if (a <= 0.8) return x;
  if (a <= 1.2) return s * (a - (a - 0.8) ** 2 / 0.8);
  return s * (1 - 0.42 * smooth(1.2, 1.65, a));
}
export function liftAngle(y: number): number {
  const a = Math.min(1, Math.abs(y)), s = Math.sign(y);
  return a <= 0.8 ? s * a : s * (0.8 + (0.8 - Math.sqrt(Math.max(0, 0.64 - 3.2 * (a - 0.8)))) / 2);
}
