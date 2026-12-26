import * as THREE from 'three';
import { picture } from '../../gpu/assets.ts';
import { squeeze, squeezed, type Fill } from '../../gpu/squeeze.ts';

const BUILDING = ['plaster', 'plaster_worn', 'plaster_moss', 'brick', 'stone', 'fieldstone', 'tile', 'tile_dark', 'slate', 'planks', 'beam', 'concrete', 'corrugated', 'rust', 'rock', 'rock_moss', 'rubble', 'hay', 'fittings'] as const;
export type SurfaceLayer = (typeof BUILDING)[number];
export const surfaceLayer = (n: SurfaceLayer): number => BUILDING.indexOf(n);

const COLOR = 1024, NORMAL = 512;
export const surfaceColor = squeezed(COLOR, BUILDING.length, true), surfaceNormal = squeezed(NORMAL, BUILDING.length, false);

let waiting: Fill[] = [];
async function loadSurfaces() {
  waiting = await Promise.all(BUILDING.flatMap((name, layer) => [
    picture(`buildings/${name}.webp`, COLOR, true).then((p) => ({ picture: p, to: surfaceColor, layer })),
    picture(`buildings/${name}_n.webp`, NORMAL, true).then((p) => ({ picture: p, to: surfaceNormal, layer })),
  ]));
}
export function uploadPropAssets(r: THREE.WebGLRenderer): void { squeeze(r, waiting); waiting = []; }
let pending: Promise<void> | null = null;
export const loadPropAssets = (): Promise<void> => (pending ??= loadSurfaces());

export const shared = {
  uEye: { value: new THREE.Vector3() },
};
