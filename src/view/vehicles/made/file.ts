import type { BufferGeometry } from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { VehicleDef } from '../../../core/types/vehicles.ts';
import { barrelModules, keepTorn } from '../burst.ts';
import { keepHollow, keepTornStand } from '../levels.ts';
import { keepSteps } from '../lod.ts';
import type { PartGeo, VehicleModel } from '../model.ts';
import { type AOVolume, volumeOf } from '../shadebake.ts';
import { keepShades } from '../shades.ts';
import { keepPlainLink, keepStand, type Stand } from '../stand.ts';
import './acts.ts';
import { read } from './graph.ts';

export interface Volume { data: Uint8Array<ArrayBuffer>; size: V3; min: V3; }
/** All of a vehicle that is computed once: its model and what the drawing, the wreck and the torn barrel make of it. */
export interface Made {
  model: VehicleModel;
  steps: Map<BufferGeometry, readonly (BufferGeometry | undefined)[]>;
  stand: Stand;
  link?: PartGeo;
  torn?: { barrel: PartGeo; stand: Stand };
  rest?: { model: VehicleModel; stand: Stand; hollow: BufferGeometry };
  shades?: { hull: Volume; turret: Volume };
}

export function readVehicle(def: VehicleDef, file: ArrayBuffer): VehicleModel {
  const { model, steps, stand, link, torn, rest, shades } = read(file) as Made, volume = ({ data, size, min }: Volume): AOVolume => volumeOf(data, size, min);
  for (const [src, list] of steps) keepSteps(src, list);
  keepStand(model, stand);
  if (link) keepPlainLink(model.running!.linkGeo!, link);
  if (torn && def.kind === 'ground') { keepTorn(model, barrelModules(def), torn.barrel); keepTornStand(torn.barrel, torn.stand); }
  if (rest) { keepStand(rest.model, rest.stand); keepHollow(rest.model, rest.hollow); model.charred = () => rest.model; }
  if (shades) keepShades(model, { hull: volume(shades.hull), turret: volume(shades.turret) });
  return model;
}
