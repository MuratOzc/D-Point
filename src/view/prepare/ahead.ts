import type * as THREE from 'three';
import type { Climate, Era, MapId, VehicleId } from '../../core/types/ids.ts';
import { fielded, roster } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import { loadPropAssets, propAssetUploads } from '../env/props/assets.ts';
import { FxSystem } from '../fx/index.ts';
import { inPieces } from '../gpu/pieces.ts';
import { loadNoise, soilFor, soilsOf } from '../env/terrain/textures.ts';
import { loadLook, readLook } from '../env/maps/index.ts';
import { MAPS, mapInfo } from '../../world/maps/list.ts';
import { canSnow } from '../../world/weather.ts';
import { fetchNeeds } from './needs.ts';
import { prime, primeGround, ready } from './programs.ts';
import type { Quality } from '../gpu/quality.ts';
import { CABINS, loadCabin } from '../vehicles/air/interior.ts';
import { loadAirSkin, paintAtHalf, withoutPaint } from '../vehicles/air/skins.ts';
import { createRig, loadModel } from '../vehicles/index.ts';
import { artTexture } from '../vehicles/look/decal.ts';
import { loadLeaves } from '../vehicles/look/leaves.ts';
import { loadMen } from '../men/stock.ts';
import { loadSkin } from '../vehicles/skin.ts';
import { whenIdle } from '../xray/gpu.ts';

const built = new Set<string>();
function build(id: VehicleId) {
  if (built.has(id)) return;
  built.add(id);
  withoutPaint(() => {
    const r = createRig(id);
    r.enlist(true);
    r.dispose();
  });
}
export function forgetBuilt(): void { built.clear(); }
const fieldedIn = (era: Era, climate: Climate) => roster(era).map((d) => fielded(d.id, climate));
export async function loadRoster(era: Era, climate: Climate): Promise<void> { await Promise.all(fieldedIn(era, climate).map(loadModel)); }
export async function buildRoster(era: Era, q: Quality, climate: Climate, part: (f: number) => void): Promise<void> {
  paintAtHalf(q.levels.textures === 'low');
  const paint = roster(era).flatMap((d) => (d.kind === 'air' ? [loadAirSkin(d.id, q.levels.textures === 'low'), ...(CABINS.has(d.id) ? [loadCabin(d.id, q.levels.textures === 'low')] : [])] : []));
  const all = fieldedIn(era, climate), files = all.map((id) => loadModel(id));
  for (const f of [...files, ...paint]) f.catch(() => {});
  for (const [i, id] of all.entries()) {
    await files[i];
    if (!built.has(id)) {
      build(id);
      part((i + 1) / all.length);
      await new Promise((r) => { setTimeout(r); });
    }
  }
  part(1);
  await Promise.all(paint);
}
const quiet = (p: Promise<unknown>) => { p.catch(() => {}); };
export function aheadOf(r: THREE.WebGLRenderer, q: Quality, id: MapId): void {
  const snow = canSnow(mapInfo(id).climate);
  quiet(primeGround(r, q, id, snow));
  prime(r, q, snow);
}
export function ahead(r: THREE.WebGLRenderer, q: Quality, era: Era, id: MapId): void {
  whenIdle(() => { aheadOf(r, q, id); });
  whenIdle(() => { for (const m of MAPS) quiet(readLook(m.id)); });
  whenIdle(() => { quiet(loadLook(id).then((look) => soilFor(q, soilsOf(look)))); });
  whenIdle(() => { quiet(ready(r).then(() => FxSystem.load(r, q))); });
  whenIdle(() => { quiet(loadPropAssets(q).then(() => ready(r)).then(() => inPieces(propAssetUploads(r), () => true))); quiet(loadLeaves()); quiet(loadSkin()); quiet(loadMen(q.levels.textures === 'low')); });
  whenIdle(() => { void fetchNeeds(undefined, era, q); });
  whenIdle(() => { void loadNoise(); });
  whenIdle(() => { for (const { id } of roster(era)) quiet(loadModel(id).then(() => { whenIdle(() => { build(id); }); })); });
  if (!q.phone) for (const d of DECALS) whenIdle(() => { artTexture(d.id); });
}
