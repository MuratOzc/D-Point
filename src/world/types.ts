import type { Vector3 } from 'three';
import type { SurfaceKind } from '../core/types/events.ts';
import type { Team, MapId, Climate, ZoneId, V3 } from '../core/types/ids.ts';
import type { Crater } from '../core/types/state.ts';
import type { AridKind } from './props/arid.ts';
import type { ClutterKind } from './props/clutter.ts';
import type { HighlandKind } from './props/highland.ts';
import type { Held } from './props/holds.ts';
import type { HomeKind } from './props/lived.ts';
import type { PlantKind } from './props/plants.ts';
import type { SeasideKind } from './props/seaside.ts';
import type { UrbanKind } from './props/urban.ts';
import type { Building } from './structures/types.ts';
import type { IceSheet } from './terrain/ice.ts';

export interface PropHit { dist: number; out: number; prop: MapProp; normal: V3; leaves?: boolean; }
export interface BattleMap {
  readonly id: MapId;
  readonly climate: Climate;
  readonly print?: string;
  readonly airHalf: number;
  readonly groundHalf: number;
  /** Half the side of the land and of its picture from above; the battlefield may be smaller. */
  readonly landHalf?: number;
  readonly waterLevel: number;
  readonly zones: { id: ZoneId; x: number; z: number; radius: number; label: string }[];
  readonly spawns: Record<Team, { ground: { x: number; z: number; yaw: number }[]; air: { x: number; z: number; alt: number; yaw: number }; airfield: { x: number; z: number; yaw: number; length: number } }>;
  readonly props: MapProp[];
  readonly buildings?: readonly Building[];
  readonly holds?: ReadonlyMap<number, readonly Held[]>;
  readonly ice?: IceSheet | null;
  height(x: number, z: number, y?: number): number;
  normal(x: number, z: number, out: Vector3, y?: number): Vector3;
  surface(x: number, z: number, y?: number): SurfaceKind;
  deckAt?(x: number, z: number, y: number): MapProp | null;
  bind?(destroyed: ReadonlySet<number>): void;
  raycastTerrain(from: Vector3, dir: Vector3, maxDist: number): number;
  raycastProps(from: Vector3, dir: Vector3, maxDist: number, destroyed: ReadonlySet<number>, through?: boolean | 'soft'): PropHit | null;
  visible(from: Vector3, to: Vector3, destroyed: ReadonlySet<number>): boolean;
  queryProps(x: number, z: number, r: number, out: MapProp[]): MapProp[];
  applyCrater(c: Crater): void;
  reopen?(x: number, z: number, r: number, destroyed: ReadonlySet<number>): void;
  clearCraters?(): void;
  strayed?(p: MapProp, x: number, z: number): number;
  /** Coarse road/open-ground route for bots, metres, start excluded. */
  findPath(fromX: number, fromZ: number, toX: number, toZ: number, fromY?: number, frail?: boolean): { x: number; z: number }[];
  open(fromX: number, fromZ: number, toX: number, toZ: number, frail?: boolean): boolean;
}
export type PropKind =
  | PlantKind | 'rock' | 'house' | 'barn' | 'church' | 'ruin' | 'wall' | 'fence'
  | 'bunker' | 'hangar' | 'tower' | 'crate' | 'silo' | 'hay' | 'pole' | 'bridge' | 'hedgehog'
  | 'viaduct' | 'pillar' | 'pier' | 'icesheet'
  | UrbanKind
  | ClutterKind | HomeKind | SeasideKind | HighlandKind | AridKind
  | CellKind;
export type CellKind =
  | 'stone_cell' | 'brick_cell' | 'plaster_cell' | 'adobe_cell' | 'timber_cell' | 'tile_cell' | 'sheet_cell' | 'concrete_cell' | 'glass_cell';
export interface MapProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  /** Collision box half extents [x,y,z] in prop space, base at y. */
  half: V3;
  crushT: number;
  /** HE needed to destroy (TNT kg); Infinity = never. */
  hp: number;
  solid: boolean;
  variant: number;
  part?: { of: number; cell: number };
  drum?: 'x' | 'y';
  deck?: true;
  floe?: true;
  /** Roof plates and rockfalls: metres the box rises per metre along local +Z. */
  slope?: number;
  /** Things on sloping ground: metres they rise per metre along local +X and +Z. */
  lean?: readonly [x: number, z: number];
  tip?: number;
}
