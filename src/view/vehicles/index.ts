import { madeVehicle } from '../../core/files.ts';
import type { Climate, VehicleId } from '../../core/types/ids.ts';
import type { VehicleLook } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import type { VehicleModel, VehicleRig } from './kit.ts';
import { readVehicle } from './made/file.ts';
import { Rig } from './rig.ts';

const cache = new Map<VehicleId, VehicleModel>(), spent = new Map<VehicleId, VehicleModel>(), asked = new Map<VehicleId, Promise<void>>();
/** The code that computes models. It puts itself here where it is loaded: in the build, the tests and the lab, never in the game. */
export const maker: { model: ((id: VehicleId) => VehicleModel) | null } = { model: null };

async function load(id: VehicleId) {
  const ask = () => fetch(madeVehicle(id)), first = await ask().catch(() => null), r = first?.ok ? first : await ask();
  if (!r.ok) throw new Error('A vehicle could not be loaded');
  cache.set(id, readVehicle(getDef(id), await r.arrayBuffer()));
  spent.delete(id);
}
export function loadModel(id: VehicleId): Promise<void> {
  if (maker.model || cache.has(id)) return Promise.resolve();
  let p = asked.get(id);
  if (!p) asked.set(id, p = load(id).finally(() => { asked.delete(id); }));
  return p;
}
/** Their coarse shapes live on the card only. Until a model has been read again the old one stays, whole near by. */
export function forgetModels(): void {
  if (!maker.model) for (const [id, m] of cache) spent.set(id, m);
  cache.clear();
}
/** In the game only after `loadModel`. */
export function getModel(id: VehicleId): VehicleModel {
  let m = cache.get(id) ?? spent.get(id);
  if (!m) {
    if (!maker.model) throw new Error(`the model of ${id} is not loaded`);
    cache.set(id, m = maker.model(id));
  }
  return m;
}
export const createRig = (id: VehicleId, look?: VehicleLook, climate?: Climate): VehicleRig => new Rig(getDef(id), getModel(id), look, climate);
