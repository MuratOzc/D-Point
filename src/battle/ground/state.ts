import { Quaternion } from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundSpec } from './spec.ts';

/** Not networked: must stay rebuildable from VehicleState alone. */
export interface GroundMem {
  comp: Float64Array;
  gear: number;
  dir: 1 | -1;
  shift: number;
  hold: number;
  engine: number;
  pedal: number;
  brake: number;
  steer: number;
  accF: number;
  accL: number;
  air: number;
  drown: number;
  shove: number;
  nudged: number;
  press: number;
  led: number;
  taut: number;
  tug: number;
  lug: number;
  check: number;
  still: number;
  floor: number;
  crushed: number[];
  heave: number;
  strain: number;
  lean: Map<number, number>;
  wedgeX: number;
  wedgeZ: number;
  ahead: number;
  astern: number;
  yawRate: number;
  pitchRate: number;
  stowing: boolean;
  aim: Quaternion;
  x: number;
  y: number;
  z: number;
}
const mem = new WeakMap<VehicleState, GroundMem>();
export function groundMem(v: VehicleState, spec: GroundSpec): GroundMem {
  let m = mem.get(v);
  if (m && Math.abs(v.pos.x - m.x) + Math.abs(v.pos.y - m.y) + Math.abs(v.pos.z - m.z) < 6) return m;
  m = {
    comp: new Float64Array(spec.contacts.length).fill(NaN), gear: 0, dir: 1, shift: 0, hold: 0, engine: 0.2, pedal: 0, brake: 0, steer: 0,
    accF: 0, accL: 0, air: 0, drown: 0, shove: 0, nudged: 0, press: 0, led: 0, taut: 0, tug: 0, lug: 0, check: 0, still: 0, floor: 0, crushed: [], heave: 0, strain: 0, lean: new Map(), wedgeX: v.pos.x, wedgeZ: v.pos.z, ahead: 0, astern: 0, yawRate: 0, pitchRate: 0, stowing: false, aim: v.quat.clone(), x: v.pos.x, y: v.pos.y, z: v.pos.z,
  };
  mem.set(v, m);
  return m;
}
