import type { Climate, VehicleId } from '../../core/types/ids.ts';
import type { VehicleLook } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import type { ModelBuilder, VehicleModel, VehicleRig } from './kit.ts';
import { AIR_MODELS } from './air/index.ts';
import { MODERN_MODELS } from './modern/index.ts';
import { Rig } from './rig.ts';
import { WW2_MODELS } from './ww2/index.ts';

const builders: Record<VehicleId, ModelBuilder<never>> = { ...WW2_MODELS, ...MODERN_MODELS, ...AIR_MODELS };
const cache = new Map<VehicleId, VehicleModel>();

export function getModel(id: VehicleId): VehicleModel {
  let m = cache.get(id);
  if (!m) {
    const def = getDef(id);
    m = (builders[id] as ModelBuilder)(def);
    cache.set(id, m);
  }
  return m;
}
export const createRig = (id: VehicleId, look?: VehicleLook, climate?: Climate): VehicleRig => new Rig(getDef(id), getModel(id), look, climate);
