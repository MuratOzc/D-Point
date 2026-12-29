import { penAt } from '../../battle/ballistics.ts';
import { mainGun } from '../../battle/match/index.ts';
import { isSled, roster } from '../../content/index.ts';
import { airTraits } from '../../content/traits.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import { named } from '../../words/index.ts';
import { faces } from './armour.ts';

const NO_CORE = new Set(['HE', 'HESH', 'HEVT', 'BOMB', 'GBU', 'NUKE', 'IRAAM']);
/** Each round of a vehicle once; machine guns only where there is nothing else. */
export function roundsOf(def: VehicleDef): ShellDef[] {
  const guns = def.weapons.filter((w) => w.kind !== 'nuke'), heavy = guns.filter((w) => w.kind !== 'mg'), seen = new Map<string, ShellDef>();
  for (const w of heavy.length ? heavy : guns) for (const { shell } of w.ammo) if (shell.pen.length || shell.tntKg > 0) seen.set(shell.id, seen.get(shell.id) ?? shell);
  return [...seen.values()];
}
const pierces = (def: VehicleDef, dist: number) => Math.round(Math.max(0, ...def.weapons.flatMap((w) => (def.kind === 'air' && w.kind !== 'autocannon' && w.kind !== 'mg' ? [] : w.ammo)).filter((a) => !NO_CORE.has(a.shell.type)).map((a) => penAt(a.shell, dist))));
const front = (def: VehicleDef) => Math.round(faces(def).find((f) => f.name === 'Hull front')?.ke ?? 0);
const gunOf = (def: VehicleDef): WeaponDef | undefined => def.weapons[Math.max(0, mainGun(def))];
const fast = (w: WeaponDef): boolean => !!w.rpm && w.kind !== 'atgm';
export const topSpeed = (def: VehicleDef): number => (def.kind === 'ground' ? def.topKmh : Math.round((def.rotor ? airTraits(def.id)!.topSpeed : def.vne) * 3.6));

export interface Measure { name: string; unit: string; of: (d: VehicleDef) => number; less?: boolean; }
const GROUND: Measure[] = [
  { name: 'Goes through at 500 m', unit: 'mm', of: (d) => pierces(d, 500) },
  { name: 'Front armour', unit: 'mm', of: front },
  { name: 'Reload', unit: 's', of: (d) => { const g = gunOf(d); return g && !fast(g) ? g.reloadS : 0; }, less: true },
  { name: 'Rate of fire', unit: 'a minute', of: (d) => { const g = gunOf(d); return g && fast(g) ? g.rpm! : 0; } },
  { name: 'Top speed', unit: 'km/h', of: topSpeed },
];
const AIR: Measure[] = [
  { name: 'Guns go through at 300 m', unit: 'mm', of: (d) => pierces(d, 300) },
  { name: 'Top speed', unit: 'km/h', of: topSpeed },
  { name: 'Weight', unit: 't', of: (d) => (d.kind === 'air' ? Math.round(d.massKg / 100) / 10 : 0), less: true },
];
export interface Standing { name: string; unit: string; value: number; at: number; others: number[]; }
/** What a vehicle can do, and where that stands among its kind, from 0 to 1. */
export function standings(def: VehicleDef): Standing[] {
  const peers = roster(def.era).filter((d) => d.kind === def.kind && !isSled(d));
  return (def.kind === 'ground' ? GROUND : AIR).flatMap(({ name, unit, of, less }) => {
    const value = of(def);
    if (!value) return [];
    const all = peers.map(of).filter((v) => v > 0), lo = Math.min(...all, value), hi = Math.max(...all, value), place = (v: number) => (hi === lo ? 0.5 : (less ? hi - v : v - lo) / (hi - lo));
    return [{ name, unit, value, at: place(value), others: all.map(place) }];
  });
}
export const stores = (def: VehicleDef): string[] => (def.kind === 'ground' ? [] : def.weapons.filter((w) => w.mount === 'pylon' && w.kind !== 'nuke').map((w) => `${w.ammo.reduce((n, a) => n + a.count, 0)} × ${named(w.ammo[0].shell.name)}`));
