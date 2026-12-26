import * as THREE from 'three';
import { picture } from '../../gpu/assets.ts';
import { atOnce, type Pieces } from '../../gpu/pieces.ts';
import type { Quality } from '../../gpu/quality.ts';
import { squeezed, squeezing, type Fill } from '../../gpu/squeeze.ts';

const BUILDING = ['plaster', 'plaster_worn', 'plaster_moss', 'brick', 'stone', 'fieldstone', 'tile', 'tile_dark', 'slate', 'planks', 'beam', 'concrete', 'corrugated', 'rust', 'rock', 'rock_moss', 'rubble', 'hay', 'fittings'] as const;
export type SurfaceLayer = (typeof BUILDING)[number];
export const surfaceLayer = (n: SurfaceLayer): number => BUILDING.indexOf(n);

const COLOR = 1024, NORMAL = 512;
export const surfaceColor = squeezed(COLOR, BUILDING.length, true), surfaceNormal = squeezed(NORMAL, BUILDING.length, false);

const waiting: Fill[] = [];
async function read(end: string, size: number, to: THREE.CompressedArrayTexture) {
  waiting.push(...await Promise.all(BUILDING.map(async (name, layer) => ({ picture: await picture(`buildings/${name}${end}.webp`, size, true), to, layer }))));
}
export const propAssetUploads = (r: THREE.WebGLRenderer): Pieces<void> => squeezing(r, waiting, COLOR / 4);
export const uploadPropAssets = (r: THREE.WebGLRenderer): void => { atOnce(propAssetUploads(r)); };
let color: Promise<void> | null = null, normal: Promise<void> | null = null;
export function loadPropAssets(q: Quality): Promise<unknown> {
  color ??= read('', COLOR, surfaceColor);
  // The shaders of Low (HD_LITE) never read the normals.
  if (q.levels.textures !== 'low') normal ??= read('_n', NORMAL, surfaceNormal);
  return Promise.all([color, normal]);
}

export const shared = {
  uEye: { value: new THREE.Vector3() },
};
