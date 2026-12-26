import type * as THREE from 'three';
import type { PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleLook, VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Seat } from '../men/man.ts';
import type { Scheme } from './livery.ts';
import type { Stain } from './paint.ts';
import type { ScarShape } from './scars.ts';
import type { MatKey } from './surfaces.ts';

export type RigGroup = PartGroup | 'barrel';
export type PartGeo = Map<MatKey, THREE.BufferGeometry>;
export interface WheelSpot { y: number; z: number; r: number; dx?: number; }
export interface RunningGear {
  roadWheels: WheelSpot[];
  steers?: number;
  pivotZ?: number;
  sprocket?: WheelSpot;
  idler?: WheelSpot;
  rollers?: WheelSpot[];
  wheelGeo: PartGeo;
  sprocketGeo?: PartGeo;
  idlerGeo?: PartGeo;
  rollerGeo?: PartGeo;
  linkGeo?: PartGeo;
  linkPitch?: number;
  sag?: number;
  linkOffset?: number;
  extra?: { spots: WheelSpot[]; geo: PartGeo; sprung?: boolean }[];
  arms?: { spots: WheelSpot[]; geo: PartGeo; from: [y: number, z: number] }[];
  grip?: number;
}
export interface VehicleModel {
  groups: Map<RigGroup, PartGeo>;
  running?: RunningGear;
  cockpit?: PartGeo;
  materials?: (def: VehicleDef, wreck: boolean) => Record<string, THREE.Material>;
  nodes?: AnimatedNode[];
  men?: readonly Seat[];
  livery?: Scheme;
  stains?: Stain[];
  charred?: () => VehicleModel;
  reactive?: readonly string[];
  animate?: (parts: MovingParts) => (s: VehicleState, dt: number, first: boolean, height?: (x: number, z: number) => number) => void;
}
export interface MovingParts { def: VehicleDef; nodes: readonly { def: AnimatedNode; obj: THREE.Group }[]; cockpit: THREE.Group; }
export interface AnimatedNode {
  name: 'prop' | 'elevator' | 'aileron_l' | 'aileron_r' | 'rudder' | 'flap' | 'radar' | 'gear' | 'burner' | 'propdisc' | 'own' | 'flush' | 'crew';
  tag?: string;
  group: RigGroup;
  pivot: V3;
  axis: V3;
  parts: PartGeo;
  gain: number;
}
export type ModelBuilder<D extends VehicleDef = VehicleDef> = (def: D) => VehicleModel;

export interface Contact { pos: THREE.Vector3; nor: THREE.Vector3; off: number; mark: ((shape: ScarShape) => void) | null; }

export interface VehicleRig {
  readonly def: VehicleDef;
  readonly root: THREE.Group;
  /** Dirt and the pattern of the paint, which every vehicle has for itself. */
  wear: number[];
  update(state: VehicleState, dt: number, height?: (x: number, z: number) => number): void;
  recoil(weapon: number): void;
  setWreck(cause: string, age?: number): boolean;
  setFirstPerson(on: boolean): void;
  setOccluded(on: boolean): void;
  reset(look?: VehicleLook): boolean;
  setLook(look: VehicleLook | undefined, force?: boolean): boolean;
  enlist(crisp: boolean): void;
  rustle(dt: number): void;
  struck(state: VehicleState, at: V3, dir: V3): Contact | null;
  muzzle(weapon: number, index: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void;
  dispose(): void;
}
