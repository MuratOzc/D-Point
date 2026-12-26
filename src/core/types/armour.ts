import type { V3 } from './ids.ts';

export type PartGroup = 'hull' | 'turret' | 'gun';
export type ArmorMaterial =
  | 'rha' | 'cast' | 'composite' | 'era' | 'structural' | 'track' | 'spaced' | 'glass';

/** Convex planar polygon in the local frame of `group`, wound counter-clockwise seen from outside. The renderer builds the visible hull from the same polygons the damage model raycasts. */
export interface ArmorPlate {
  id: string;
  name: string;
  group: PartGroup;
  material: ArmorMaterial;
  verts: V3[];
  thicknessMm: number;
  ke?: number;
  ce?: number;
  hidden?: boolean;
}

export type CrewRole = 'driver' | 'gunner' | 'loader' | 'commander' | 'radio' | 'pilot' | 'tailgunner';
export type ModuleType =
  | 'engine' | 'transmission' | 'radiator' | 'fuel' | 'ammo' | 'breech' | 'barrel'
  | 'traverse' | 'elevation' | 'optics' | 'track_l' | 'track_r' | 'autoloader' | 'radio' | 'radar'
  | 'wing_l' | 'wing_r' | 'tail' | 'controls' | 'gear' | 'launcher' | 'rotor' | 'tail_rotor';

/** Axis-aligned (in group space) box volume; `size` is full extents. */
export interface PartVolume {
  id: string;
  group: PartGroup;
  center: V3;
  size: V3;
  shape?: 'box' | 'cylX' | 'cylY' | 'cylZ';
}
export interface CrewDef extends PartVolume { role: CrewRole; name: string; }
export interface ModuleDef extends PartVolume {
  type: ModuleType;
  name: string;
  hp: number;
  /** Ammo racks: rounds stored here when fully loaded, and order in which racks empty (0 empties last). */
  rounds?: number;
  order?: number;
  gap?: number;
  blowout?: boolean;
}
