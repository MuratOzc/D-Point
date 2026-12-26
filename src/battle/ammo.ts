import { Quaternion, Vector3 } from 'three';
import type { ModuleDef } from '../core/types/armour.ts';
import type { VehicleState } from '../core/types/state.ts';
import type { GroundDef, VehicleDef } from '../core/types/vehicles.ts';
import { rackRounds } from './damage/index.ts';
import { mainGun, maxOf, roomFor } from './match/index.ts';

export type Mix = readonly number[];
export interface Rack {
  index: number;
  def: ModuleDef;
  risk: 'exposed' | 'vented' | 'low';
}
export const trackTop = (def: GroundDef): number => (def.wheeled ? def.running.wheelRadius * 2 : Math.max(def.running.wheelRadius * 2.05, def.running.clearance * 1.7));
const heightOf = (def: GroundDef, m: ModuleDef) => m.center[1] + (m.group === 'hull' ? 0 : def.turret.pivot[1]) + (m.group === 'gun' ? def.gun.pivot[1] : 0);

export function racksOf(def: VehicleDef): Rack[] {
  if (def.kind !== 'ground' || def.airscrew) return [];
  return def.modules.map((m, index): Rack => ({ index, def: m, risk: m.blowout ? 'vented' : heightOf(def, m) > trackTop(def) ? 'exposed' : 'low' }))
    .filter((r) => (r.def.type === 'ammo' || r.def.type === 'autoloader') && (r.def.rounds ?? 0) > 0)
    .sort((a, b) => (a.def.order ?? 0) - (b.def.order ?? 0) || a.index - b.index);
}
export function rackFill(def: GroundDef, mix: Mix): number[] {
  const only = { ...def, weapons: [def.weapons[mainGun(def)]] }, v = { pos: new Vector3(), quat: new Quaternion(), modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), weapons: [{ ammo: [...mix] }] } as unknown as VehicleState;
  return racksOf(def).map((r) => Math.round(rackRounds(v, only, r.index)));
}

export const total = (mix: Mix): number => mix.reduce((a, b) => a + b, 0);
export const fullMix = (def: VehicleDef): number[] => def.weapons[mainGun(def)]?.ammo.map((a) => a.count) ?? [];
function scaled(def: VehicleDef, rounds: number) {
  const f = rounds / roomFor(def), out = fullMix(def).map((n) => (n ? Math.max(1, Math.floor(n * f)) : 0));
  for (let i = 0; total(out) < rounds && i < 1e4; i++) { const k = i % out.length; if (out[k] < fullMix(def)[k]) out[k]++; }
  return out;
}
export function lightMix(def: GroundDef): number[] {
  const racks = racksOf(def), room = roomFor(def), capacity = racks.reduce((n, r) => n + r.def.rounds!, 0);
  let safe = 0;
  for (const r of racks) { if (r.risk === 'exposed') break; safe += r.def.rounds!; }
  const share = safe / (capacity || 1);
  return scaled(def, Math.round(room * (share >= 0.25 && share <= 0.7 ? share : 0.4)));
}
export function put(def: VehicleDef, mix: Mix, type: number, rounds: number): number[] {
  const others = total(mix) - (mix[type] ?? 0), most = Math.min(maxOf(def, type), roomFor(def) - others);
  return mix.map((n, i) => (i === type ? Math.max(0, Math.min(most, Math.round(Number.isFinite(rounds) ? rounds : 0))) : n));
}
export function cleanMix(def: VehicleDef, raw: unknown): number[] | null {
  const gun = def.weapons[mainGun(def)];
  if (!gun || !Array.isArray(raw) || raw.length !== gun.ammo.length || raw.some((n, i) => !Number.isInteger(n) || n < 0 || n > maxOf(def, i))) return null;
  const sum = total(raw as number[]);
  return sum >= 1 && sum <= roomFor(def) ? [...raw as number[]] : null;
}
export const stepOf = (def: VehicleDef): number => { const room = roomFor(def); return room > 2000 ? 100 : room > 400 ? 20 : 1; };
