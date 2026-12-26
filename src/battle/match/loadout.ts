import type { AirDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';

export const mainGun = (def: VehicleDef): number => (def.kind === 'ground' ? def.weapons.findIndex((w, i) => w.mount === 'gun' && (w.kind !== 'mg' || i === 0)) : -1);
export const roomFor = (def: VehicleDef): number => def.weapons[mainGun(def)]?.ammo.reduce((n, a) => n + a.count, 0) ?? 0;
export const maxOf = (def: VehicleDef, type: number): number => {
  const a = def.weapons[mainGun(def)]?.ammo[type];
  return !a ? 0 : a.limited ? a.count : roomFor(def);
};
export function mixError(def: VehicleDef, mix: readonly number[] | undefined): string | null {
  const gun = def.weapons[mainGun(def)];
  if (!mix || !gun) return null;
  if (mix.length !== gun.ammo.length || mix.some((n) => !Number.isInteger(n) || n < 0)) return 'Choose your ammunition again';
  const over = gun.ammo.findIndex((_, i) => mix[i] > maxOf(def, i)), sum = mix.reduce((a, b) => a + b, 0), room = roomFor(def);
  if (sum > room) return `Too much ammunition: ${sum} rounds, room for ${room}`;
  if (over >= 0) return `Only ${gun.ammo[over].count} rounds of ${gun.ammo[over].shell.name} are available`;
  return sum < 1 ? 'Take at least one round' : null;
}

export const isHeavyStore = (w: WeaponDef): boolean => w.mount === 'pylon' && w.kind !== 'aam' && w.kind !== 'nuke';
export const needsStores = (def: AirDef): boolean => def.storesCost === undefined;

export interface Load { ammo?: readonly number[]; stores?: 'guns' | 'full'; nuke?: boolean; }
export function loadout(def: VehicleDef, o: Load): number[][] {
  const main = mainGun(def);
  return def.weapons.map((w, i) => {
    if (i === main && o.ammo) return [...o.ammo];
    const none = w.kind === 'nuke' ? !o.nuke : isHeavyStore(w) && (o.nuke ? w.kind === 'bombs' : o.stores === 'guns');
    return w.ammo.map((a) => (none ? 0 : a.count));
  });
}
