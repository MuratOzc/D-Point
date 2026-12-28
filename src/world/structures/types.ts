import type { CellKind, PropKind } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';

export type CellMat = 'stone' | 'brick' | 'plaster' | 'adobe' | 'timber' | 'tile' | 'sheet' | 'concrete' | 'glass';
export type CellPart = 'wall' | 'gable' | 'window' | 'door' | 'floor' | 'roof' | 'chimney' | 'partition' | 'frame' | 'pier' | 'deck' | 'balcony' | 'dressing';

export type WallId =
  | 'plaster' | 'plaster_worn' | 'plaster_moss' | 'stucco' | 'limewash' | 'stone' | 'ashlar' | 'fieldstone' | 'brick' | 'brick_dark' | 'adobe' | 'mud' | 'mud_worn'
  | 'planks' | 'log' | 'halftimber' | 'sheet' | 'sheet_rust' | 'concrete' | 'tiles';
export type CoverId = 'tile' | 'tile_dark' | 'slate' | 'thatch' | 'shingle' | 'sheet' | 'sheet_rust' | 'zinc' | 'felt' | 'adobe' | 'concrete' | 'plaster' | 'glass';
export type RoofId = 'gable' | 'hip' | 'halfhip' | 'flat' | 'shed' | 'mansard' | 'sawtooth' | 'barrel' | 'dome' | 'pyramid' | 'spire' | 'none';
export type WindowId = 'casement' | 'tall' | 'small' | 'arch' | 'strip' | 'shop' | 'slit' | 'lancet' | 'louvre' | 'screen' | 'open' | 'openarch' | 'none';
export type DoorId = 'door' | 'double' | 'gate' | 'roller' | 'hangar' | 'portal' | 'passage' | 'archway';
export type Side = 'front' | 'back' | 'left' | 'right';

export interface DoorSpec {
  kind: DoorId;
  at?: number;
  w?: number;
  h?: number;
}
export interface Facade {
  bay?: number;
  window?: WindowId;
  w?: number;
  h?: number;
  sill?: number;
  skip?: number;
  doors?: readonly (DoorSpec | DoorId)[];
  shutters?: boolean;
  balcony?: number;
  ground?: Omit<Facade, 'ground' | 'balcony' | 'doors'>;
}
export interface RoofSpec {
  type: RoofId;
  cover?: CoverId;
  pitch?: number;
  rise?: number;
  over?: number;
  axis?: 'x' | 'z';
  falls?: Side;
  parapet?: number;
  battlements?: boolean;
  dormers?: number;
  teeth?: number;
  chimneys?: number;
}
export interface WingSpec {
  at?: readonly [x: number, z: number];
  base?: number;
  size: readonly [x: number, z: number];
  storeys?: number;
  storey?: number;
  ground?: number;
  wall?: WallId;
  upper?: WallId;
  thick?: number;
  facade?: Facade;
  front?: Facade | false;
  back?: Facade | false;
  left?: Facade | false;
  right?: Facade | false;
  roof?: RoofId | RoofSpec;
  floors?: 'timber' | 'concrete' | false;
  rooms?: boolean;
  round?: number;
  taper?: number;
}
export interface BlockSpec {
  name?: string;
  at: readonly [x: number, y: number, z: number];
  size: readonly [x: number, y: number, z: number];
  look: BlockLook;
  mat?: CellMat;
  yaw?: number;
  cuts?: number;
  crushT?: number;
  hp?: number;
  slope?: number;
  solid?: boolean;
  tint?: number;
  on?: string;
}
export type BlockLook = 'box' | 'column' | 'beam' | 'lattice' | 'tank' | 'pipe' | 'sandbags' | 'plank' | 'awning' | 'sign' | 'rail' | 'sail' | 'fitted';

export interface StyleSpec {
  wall?: number;
  roof?: number;
  trim?: number;
  paint?: number;
  quoins?: boolean;
  cornice?: boolean;
  plinth?: number;
  gutters?: boolean;
  snow?: number;
  lit?: number;
  lived?: boolean;
}
export interface BuildingSpec extends WingSpec {
  name: string;
  kind?: PropKind;
  seed?: number;
  style?: StyleSpec;
  wings?: readonly WingSpec[];
  blocks?: readonly BlockSpec[];
  ruin?: number;
  open?: boolean;
  grain?: 'fine' | 'coarse' | 'bulk';
}

export interface Opening { kind: WindowId | DoorId; s0: number; s1: number; y0: number; y1: number; bay: number; storey: number; shutters: boolean; balcony: boolean; }
export interface Wall {
  o: readonly [x: number, z: number];
  u: readonly [x: number, z: number];
  n: readonly [x: number, z: number];
  yaw: number;
  length: number;
  thick: number;
  levels: readonly number[];
  openings: Opening[];
  look: WallId;
  upper: WallId;
  trim: number;
  inner: boolean;
  lean: number;
  bend: number;
  wing: number;
}
export interface Plane {
  o: V3;
  u: readonly [x: number, z: number];
  n: readonly [x: number, z: number];
  yaw: number;
  length: number;
  run: number;
  rise: number;
  in0: number;
  in1: number;
  over: number;
  end0: number;
  end1: number;
  cover: CoverId;
  thick: number;
  ridge: boolean;
  lined: boolean;
}
export type Form =
  | { t: 'panel'; holes: readonly number[]; wall: number; quad: readonly [s0: number, y0: number, s1: number, y1: number, s2: number, y2: number, s3: number, y3: number]; outer: boolean }
  | { t: 'pane' | 'leaf'; wall: number; opening: number; part: number; parts: number }
  | { t: 'roof'; plane: number; q0: number; q1: number; f0: number; f1: number }
  | { t: 'rib'; plane: number; s: number; q0: number; q1: number; bay: number }
  | { t: 'floor'; x0: number; z0: number; x1: number; z1: number; y: number; mat: 'timber' | 'concrete'; wing: number; deck: boolean; cover: CoverId | null; joists: 'x' | 'z' }
  | { t: 'dormer'; plane: number; s: number; w: number; h: number; q: number }
  | { t: 'chimney'; w: number; d: number; y0: number; y1: number; top: boolean; look: WallId }
  | { t: 'block'; look: BlockLook; size: V3; tint: number | null; first: boolean; last: boolean }
  | { t: 'balcony'; wall: number; opening: number };

export interface Cell {
  name: string;
  part: CellPart;
  mat: CellMat;
  c: V3;
  h: V3;
  yaw: number;
  slope: number;
  hp: number;
  crushT: number;
  massT: number;
  solid: boolean;
  need: number;
  sup: readonly (readonly [cell: number, weight: number])[];
  form: Form;
}
export interface Topple { base: readonly number[]; load: readonly number[]; above: number; need: number; }
export interface Style { wall: number; roof: number; trim: number; paint: number; quoins: boolean; cornice: boolean; plinth: number; gutters: boolean; snow: number; lit: number; lived: boolean; }
export interface BuildingShape {
  readonly name: string;
  readonly kind: PropKind;
  readonly seed: number;
  readonly half: V3;
  readonly cells: readonly Cell[];
  readonly topples: readonly Topple[];
  readonly walls: readonly Wall[];
  readonly planes: readonly Plane[];
  readonly style: Style;
  readonly grounds: readonly { x: number; z: number; w: number; d: number; round: number; look: WallId; inner: 'timber' | 'concrete' }[];
  readonly lost: readonly Cell[];
  readonly open: boolean;
}
export type Skin = Pick<StyleSpec, 'wall' | 'roof' | 'trim' | 'paint'>;
export interface Placed { shape: BuildingShape; x: number; y: number; z: number; yaw: number; skin?: Skin; rubble?: boolean; }
export interface Building extends Placed {
  index: number;
  first: number;
  count: number;
  c: number;
  s: number;
}
export type { CellKind };
