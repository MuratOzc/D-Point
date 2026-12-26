import type * as THREE from 'three';
import type { MapId, V3 } from '../../../core/types/ids.ts';
import type { MapProp, PropKind } from '../../../world/types.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Quality } from '../../gpu/quality.ts';
import { PROP_ART, type PropArt } from '../props/registry.ts';
import type { SoilSlot, SoilSpec } from '../terrain/textures.ts';
import type { WaterLook } from '../terrain/water.ts';
import { look as valley } from './valley.ts';

export interface GrassLook { species: 'meadow' | 'steppe' | 'dune' | 'winter' | 'macchia'; height: number; density: number; low?: V3; tip?: V3; dryLow?: V3; dryTip?: V3; reeds?: boolean; }
export interface Extras { object: THREE.Object3D; update?(camera: THREE.PerspectiveCamera, dt: number): void; onLost?(prop: MapProp): void; dispose(): void; }
export interface ExtrasContext { map: GameMap; quality: Quality; }

export interface MapLook {
  soil?: Partial<Record<SoilSlot, Partial<SoilSpec>>>;
  glsl?: { pars?: string; before?: string; after?: string; cover?: string };
  wide?: { from: number; dry: number; lane?: number; laneFrom?: number; laneTone?: V3; road?: number; tone?: V3; deep?: V3; dunes?: boolean };
  uniforms?(map: GameMap): Record<string, THREE.IUniform>;
  crown?: [V3, V3, V3];
  snowLine?: [number, number];
  water?: Partial<WaterLook>;
  grass?: GrassLook | null;
  props?: Partial<Record<PropKind, PropArt>>;
  tint?: Partial<Record<PropKind, V3>>;
  extras?(c: ExtrasContext): Extras;
}

const LOOKS: Partial<Record<MapId, () => Promise<{ look: MapLook }>>> = {
  snow: () => import('./snow.ts'),
  city: () => import('./city.ts'),
  desert: () => import('./desert.ts'),
  coast: () => import('./coast.ts'),
};
const loaded = new Map<MapId, MapLook>([['valley', valley]]);
export function useLook(id: MapId, look: MapLook): void {
  loaded.set(id, look);
  Object.assign(PROP_ART, look.props);
}

export async function loadLook(id: MapId): Promise<MapLook> {
  if (!loaded.has(id) && LOOKS[id]) useLook(id, (await LOOKS[id]()).look);
  return lookOf(id);
}
export const lookOf = (id: MapId): MapLook => loaded.get(id) ?? valley;
