import type * as THREE from 'three';
import type { Climate, VehicleId } from '../../core/types/ids.ts';
import type { VehicleLook } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import type { ModelBuilder, PartGeo, VehicleModel, VehicleRig } from './kit.ts';
import { AIR_MODELS } from './air/index.ts';
import { welded } from './lod.ts';
import { MODERN_MODELS } from './modern/index.ts';
import { Rig } from './rig.ts';
import { WW2_MODELS } from './ww2/index.ts';

const builders: Record<VehicleId, ModelBuilder<never>> = { ...WW2_MODELS, ...MODERN_MODELS, ...AIR_MODELS };
const cache = new Map<VehicleId, VehicleModel>();

function compact(m: VehicleModel): VehicleModel {
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(), run = m.running, { charred } = m;
  const tidy = (parts: PartGeo | undefined) => parts?.forEach((g, key) => {
    if (g.index) return;
    let w = done.get(g);
    if (!w) done.set(g, w = welded(g));
    parts.set(key, w);
  });
  for (const parts of [...m.groups.values(), ...(m.nodes ?? []).map((n) => n.parts), m.cockpit]) tidy(parts);
  if (run) for (const parts of [run.wheelGeo, run.sprocketGeo, run.idlerGeo, run.rollerGeo, run.linkGeo, ...[...(run.extra ?? []), ...(run.arms ?? [])].map((e) => e.geo)]) tidy(parts);
  let rest: VehicleModel | null = null;
  if (charred) m.charred = () => (rest ??= compact(charred()));
  return m;
}
export function getModel(id: VehicleId): VehicleModel {
  let m = cache.get(id);
  if (!m) {
    const def = getDef(id);
    m = compact((builders[id] as ModelBuilder)(def));
    cache.set(id, m);
  }
  return m;
}
export const createRig = (id: VehicleId, look?: VehicleLook, climate?: Climate): VehicleRig => new Rig(getDef(id), getModel(id), look, climate);
