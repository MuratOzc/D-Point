import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import { cleanMix, lightMix } from '../../battle/ammo.ts';
import { store, type VehicleLoad } from '../../play/store.ts';
import { needsStores } from '../../battle/match/index.ts';

export const loadOf = (id: VehicleId): VehicleLoad => store.get().loads[id] ?? {};
export function setLoad(id: VehicleId, patch: VehicleLoad): void { store.set({ loads: { ...store.get().loads, [id]: { ...loadOf(id), ...patch } } }); }
export const mixOf = (def: VehicleDef): number[] | null => (def.kind === 'ground' ? cleanMix(def, loadOf(def.id).mix) ?? lightMix(def) : null);
export const storesOf = (def: VehicleDef): 'guns' | 'full' => (def.kind === 'air' && !needsStores(def) ? loadOf(def.id).stores ?? 'full' : 'full');
