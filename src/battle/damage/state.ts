import type { CrewRole } from '../../core/types/armour.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';

export interface Swap { from: number; to: number; left: number; total: number; }
interface Runtime { era: Set<number>; swap: Swap | null; }
const runtimes = new WeakMap<VehicleState, Runtime>();
export function runtime(v: VehicleState): Runtime {
  let r = runtimes.get(v);
  if (!r) runtimes.set(v, (r = { era: new Set(), swap: null }));
  return r;
}
export const eraSpent = (v: VehicleState, def: VehicleDef): string[] => [...(runtimes.get(v)?.era ?? [])].map((i) => def.plates[i].id);
export const eraIndices = (v: VehicleState): number[] => [...(runtimes.get(v)?.era ?? [])].sort((a, b) => a - b);
export function setEraSpent(v: VehicleState, plates: readonly number[]): void {
  const { era } = runtime(v);
  era.clear();
  for (const i of plates) era.add(i);
}

const stowed = (def: VehicleDef, i: number) => {
  const w = def.weapons[i];
  return def.kind === 'ground' ? w.mount === 'gun' && w.kind !== 'mg' : w.kind === 'autocannon' || w.kind === 'mg';
};
const storesAmmo = (def: VehicleDef, i: number) => (def.modules[i].type === 'ammo' || def.modules[i].type === 'autoloader') && (def.modules[i].rounds ?? 0) > 0;

export function rackRounds(v: VehicleState, def: VehicleDef, index: number): number {
  if (!storesAmmo(def, index) || v.modules[index].hp <= 0) return 0;
  let full = 0, now = 0, capacity = 0, before = 0;
  for (let i = 0; i < def.weapons.length; i++) {
    if (!stowed(def, i)) continue;
    const out = def.weapons[i].byHandS ? [def.weapons[i].magazine!, v.weapons[i].magazine] as const : [0, 0] as const;
    full -= out[0];
    now -= out[1];
    for (const a of def.weapons[i].ammo) full += a.count;
    for (const n of v.weapons[i].ammo) now += n;
  }
  if (!full) return 0;
  const mine = def.modules[index], order = mine.order ?? 0;
  for (let i = 0; i < def.modules.length; i++) {
    if (!storesAmmo(def, i)) continue;
    const m = def.modules[i], o = m.order ?? 0;
    capacity += m.rounds!;
    if (v.modules[i].hp > 0 && (o < order || (o === order && i < index))) before += m.rounds!;
  }
  return Math.max(0, Math.min(mine.rounds!, (now / full) * capacity - before));
}
export function rackLevels(v: VehicleState, def: VehicleDef): ReadonlyMap<number, number> | null {
  if (def.kind !== 'ground') return null;
  const gun = def.weapons.find((_, i) => stowed(def, i));
  let out: Map<number, number> | null = null;
  for (let i = 0; i < def.modules.length; i++) {
    if (!storesAmmo(def, i)) continue;
    const m = def.modules[i], rounds = rackRounds(v, def, i);
    if (rounds > m.rounds! - 0.5) continue;
    (out ??= new Map()).set(i, rounds < 0.5 ? 0 : Math.min(1, Math.max(rounds / m.rounds!, (gun?.ammo[0]?.shell.caliberMm ?? 0) / 1000 / m.size[1])));
  }
  return out;
}
export function loseRounds(v: VehicleState, def: VehicleDef, index: number): void {
  const rounds = rackRounds(v, def, index);
  if (rounds <= 0) return;
  let held = 0;
  for (let i = 0; i < def.modules.length; i++) held += rackRounds(v, def, i);
  const keep = Math.max(0, 1 - rounds / held);
  for (let i = 0; i < def.weapons.length; i++) {
    if (!stowed(def, i)) continue;
    const { ammo, magazine } = v.weapons[i], out = def.weapons[i].byHandS ? magazine : 0;
    for (let k = 0; k < ammo.length; k++) ammo[k] = out + Math.floor((ammo[k] - out) * keep + 1e-6);
  }
}

export const crewUp = (v: VehicleState, i: number): boolean => v.crew[i].hp > 0;
export function roleHp(v: VehicleState, def: VehicleDef, role: CrewRole): number {
  let best = 0;
  for (let i = 0; i < def.crew.length; i++) if (def.crew[i].role === role && v.crew[i].hp > best) best = v.crew[i].hp;
  return best;
}
export const minCrew = (def: VehicleDef): number => (def.kind === 'air' || def.crew.length <= 2 ? 1 : 2);
export function crewLost(v: VehicleState, def: VehicleDef): boolean {
  let up = 0, pilots = 0, flying = 0;
  for (let i = 0; i < def.crew.length; i++) {
    const ok = v.crew[i].hp > 0;
    if (ok) up++;
    if (def.crew[i].role === 'pilot') { pilots++; if (ok) flying++; }
  }
  return up < minCrew(def) || (pilots > 0 && flying === 0);
}
export function airframeLost(v: VehicleState, def: VehicleDef): boolean {
  if (def.kind !== 'air') return false;
  for (let i = 0; i < def.modules.length; i++) {
    const t = def.modules[i].type;
    if ((t === 'wing_l' || t === 'wing_r' || t === 'tail') && v.modules[i].hp <= 0) return true;
  }
  return false;
}
