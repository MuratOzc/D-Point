import type { VehicleState } from '../../core/types/state.ts';

/** Not networked: must stay rebuildable from VehicleState alone. */
export interface AirMem {
  thrust: number;
  gear: number;
  onGround: boolean;
  belly: boolean;
  stress: number;
  hold: number;
  trim: number;
  still: number;
  ax: number;
  ay: number;
  az: number;
  rx: number;
  ry: number;
  rz: number;
  side: number;
  departing: boolean;
  pull: number;
  g: number;
  flutter: number;
}
export const airMem = new WeakMap<VehicleState, AirMem>();
