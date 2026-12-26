import * as THREE from 'three';
import type { Climate } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { paintOf, patternScale, type Livery } from '../../content/paints.ts';
import { GROUND_TRAITS, type GroundTraits } from '../../content/traits.ts';

export const theatre: { climate: Climate } = { climate: 'temperate' };
export const soil = { mud: { value: new THREE.Color() }, dust: { value: new THREE.Color() } };
const SOIL: Record<Climate, [mud: number, dust: number]> = { temperate: [0x4a3c2b, 0x8a7a60], coastal: [0x5b4a34, 0xa08e6e], arid: [0x8a6d48, 0xa08357], snow: [0x55504a, 0xb9bcbe] };
export function setTheatre(c: Climate): void {
  theatre.climate = c;
  soil.mud.value.set(SOIL[c][0]);
  soil.dust.value.set(SOIL[c][1]);
}
setTheatre('temperate');

type Scheme = Partial<Record<Climate, Partial<Livery>>>;
const SAND = 0xa9946a, WHITE = 0xc3c6c2;
const sprayed: Partial<Livery> = { base: 0x978256, camo: [0x4b5236, 0x5d4231], pattern: 'bands', size: 1.2, cover: [0.28, 0.24], soft: 0.05 };
const german: Scheme = { temperate: sprayed, coastal: sprayed, arid: { ...sprayed, base: 0xab9563, camo: [0x6f6c4a, 0x7d5a3c], cover: [0.24, 0], size: 1.35 }, snow: { ...sprayed, wash: 0.66 } };
const GREEN: Partial<Livery> = { base: 0x494c31 }, DRAB: Partial<Livery> = { base: 0x4b4831 };
const soviet: Scheme = { temperate: GREEN, coastal: GREEN, arid: { pattern: 'patches', camo: [SAND, 0x5b4632], size: 1.7, cover: [0.36, 0.14], soft: 0.05, ...GREEN }, snow: { ...GREEN, wash: 0.68 } };
const american: Scheme = { temperate: DRAB, coastal: DRAB, arid: { pattern: 'patches', camo: [0x8f7b52, 0x8f7b52], size: 1.6, cover: [0.34, 0], soft: 0.06, ...DRAB }, snow: { ...DRAB, wash: 0.62 } };
const nato: Scheme = {
  temperate: { pattern: 'patches', size: 1.9, cover: [0.27, 0.24], soft: 0.012 }, coastal: { pattern: 'patches', size: 1.9, cover: [0.27, 0.24], soft: 0.012 },
  arid: { pattern: 'plain', base: 0x846c47 }, snow: { pattern: 'patches', size: 2.2, cover: [0.36, 0.2], soft: 0.03, camo: [WHITE, 0x2b2c28] },
};
const russian: Scheme = { temperate: { pattern: 'plain' }, coastal: { pattern: 'plain' }, arid: { pattern: 'patches', camo: [SAND, 0x3a3b30], size: 2, cover: [0.36, 0.18], soft: 0.03 }, snow: { pattern: 'patches', camo: [WHITE, 0x33362c], size: 2.1, cover: [0.34, 0.2], soft: 0.03 } };
const twoTone: Partial<Livery> = { pattern: 'patches', size: 2.1, cover: [0.34, 0], soft: 0.012 };
const SCHEMES: Record<GroundTraits['livery'], Scheme> = { german, soviet, american, nato, british: { ...nato, temperate: twoTone, coastal: twoTone }, russian, none: {} };
export function liveryOf(def: VehicleDef, climate: Climate, own?: Scheme, paint?: string | null): Livery {
  const chosen = paintOf(paint)?.livery;
  if (chosen) return { ...chosen, size: chosen.size * patternScale(def), chosen: true };
  return { base: def.paint.base, camo: def.paint.camo, pattern: def.kind === 'air' ? 'sheet' : 'plain', size: 1.5, cover: [0.3, 0.2], soft: 0.03, ...(def.kind === 'ground' ? SCHEMES[GROUND_TRAITS[def.id].livery][climate] : null), ...own?.[climate] };
}
export type { Livery, Scheme };
