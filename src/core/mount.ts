import { DEG, FOLD_SPAN, foldedBy, type Mount } from './math.ts';
import type { GroundDef, VehicleDef } from './types/vehicles.ts';

const mounts = new WeakMap<GroundDef, Mount>();
export function groundMount(def: GroundDef): Mount {
  let m = mounts.get(def);
  if (!m) {
    const { pivot: gun, fold, elevMax } = def.gun;
    m = { turret: def.turret.pivot, gun, fold: fold && { hinge: fold.hinge, swing: fold.swingDeg * DEG, from: elevMax * DEG } };
    mounts.set(def, m);
  }
  return m;
}
export const mountOf = (def: VehicleDef): Mount | null => (def.kind === 'ground' ? groundMount(def) : null);
export const pitchLimit = (def: GroundDef): number => def.gun.elevMax * DEG + (def.gun.fold ? FOLD_SPAN : 0);
export const folded = (def: VehicleDef, gunPitch: number): number => (def.kind === 'ground' ? foldedBy(groundMount(def).fold, gunPitch) : 0);
