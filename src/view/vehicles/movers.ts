import * as THREE from 'three';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Mover } from '../post/movers.ts';

const BARREL_M = 7, GROUND_M = 0.12, LOOSE_M = 0.3;

/** The parts of a vehicle that turn against each other, those first that lie within the room of others. */
export function moversOf(def: VehicleDef, root: THREE.Object3D, turret: THREE.Object3D): Mover[] {
  const [w, h, l] = def.dims, x = w / 2 + LOOSE_M, z = l / 2 + LOOSE_M;
  if (def.kind !== 'ground') return [{ node: root, low: new THREE.Vector3(-x, -h, -z), high: new THREE.Vector3(x, h, z) }];
  return [
    { node: turret, low: new THREE.Vector3(-x, 0, -z), high: new THREE.Vector3(x, h, z + BARREL_M) },
    { node: root, low: new THREE.Vector3(-x, GROUND_M, -z), high: new THREE.Vector3(x, h + 1, z) },
  ];
}
