import type { VehicleDef } from '../../core/types/vehicles.ts';
import { isSecondary, isStore } from '../../battle/match/fire.ts';

export interface RoundSlot { weapon: number; ammo: number; }
export const roundSlots = (def: VehicleDef): RoundSlot[] => (def.kind === 'ground' ? def.weapons.flatMap((w, weapon) => (isSecondary(def, w) ? [] : w.ammo.map((_, ammo) => ({ weapon, ammo })))) : []);
export const storeSlots = (def: VehicleDef): number[] => (def.kind === 'air' ? def.weapons.flatMap((w, i) => (isStore(w) ? [i] : [])) : []);
