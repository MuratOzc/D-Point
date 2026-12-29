import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { MapId, V3 } from '../../src/core/types/ids.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { createMap, type GameMap } from './maps.ts';

registerHooks({ load(url, context, next) { const r = next(url, context); if (/src\/view\/.*assets\.ts$/.test(url)) r.source = String(r.source).replaceAll('import.meta.env.BASE_URL', '"/"'); return r; } });
Object.assign(globalThis, {
  self: globalThis,
  ProgressEvent: class { type: string; constructor(type: string) { this.type = type; } },
  Request: class { url: string; constructor(url: string) { this.url = url; } },
  createImageBitmap: () => Promise.resolve({ width: 1, height: 1, close() {} }),
  fetch: (u: string | { url: string }) => Promise.resolve(new Response(readFileSync(`public${typeof u === 'string' ? u : u.url}`))),
});
const { QUALITY, at } = await import('../../src/view/gpu/quality.ts'), { loadLook } = await import('../../src/view/env/maps/index.ts');
const { BAKED, loadBaked } = await import('../../src/view/env/props/baked.ts'), { Structures } = await import('../../src/view/env/props/structures.ts');
const { PROP_ART } = await import('../../src/view/env/props/registry.ts');
export const topples = (p: MapProp): boolean => !!(BAKED[p.kind] ?? PROP_ART[p.kind])?.topple;
export const { TREE_KINDS } = await import('../../src/view/env/plants/treeGeom.ts');

export interface Placed { p: MapProp; id: number[]; pane: number[] | null; gone: boolean; wreck: object | null; wreckSize: V3; model: { batch: { mesh: THREE.BatchedMesh; flat: { value: THREE.DataTexture } }; at: number[]; steps: number[]; high: number }; }
export interface Raised { map: GameMap; view: InstanceType<typeof Structures>; items: Placed[]; meshes: THREE.BatchedMesh[]; megabytes: number; look(cam: THREE.PerspectiveCamera, vehicles?: VehicleState[], dt?: number): void; }
export const raise = async (id: MapId): Promise<Raised> => build(await createMap(id));
export async function build(map: GameMap): Promise<Raised> {
  const meshes: THREE.BatchedMesh[] = [];
  await loadLook(map.id);
  const baked = await loadBaked(map, QUALITY.high);
  baked.uploads = function* () {};
  const view = new Structures(map, at(QUALITY.high, 'distance'), () => {});
  view.group.traverse((o) => { if ((o as THREE.BatchedMesh).isBatchedMesh) meshes.push(o as THREE.BatchedMesh); });
  return { map, view, items: (view as unknown as { items: Placed[] }).items, meshes, megabytes: baked.megabytes, look: (cam, vehicles = [], dt = 1 / 60) => { cam.updateMatrixWorld(); view.update(cam, dt, null as never, vehicles); } };
}
