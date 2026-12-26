import type * as THREE from 'three';
import type { Climate, Era, VehicleId } from '../../core/types/ids.ts';
import { fielded, getDef, roster } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import { loadPropAssets } from '../env/props/assets.ts';
import { FxSystem } from '../fx/index.ts';
import { noiseTexture, soilFor, waveTexture } from '../env/terrain/textures.ts';
import { fetchNeeds } from './needs.ts';
import { prime } from './programs.ts';
import type { Quality } from '../gpu/quality.ts';
import { CABINS, loadCabin } from '../vehicles/air/interior.ts';
import { loadAirSkin } from '../vehicles/air/skins.ts';
import { createRig } from '../vehicles/index.ts';
import { artTexture } from '../vehicles/look/decal.ts';
import { loadLeaves } from '../vehicles/look/leaves.ts';
import { loadMen } from '../men/stock.ts';
import { loadShades } from '../vehicles/shades.ts';
import { loadSkin } from '../vehicles/skin.ts';
import { whenIdle } from '../xray/gpu.ts';

const built = new Set<string>();
function build(id: VehicleId) {
  if (built.has(id)) return;
  built.add(id);
  const r = createRig(id);
  r.enlist(true);
  r.dispose();
}
export async function buildRoster(era: Era, q: Quality, climate: Climate, part: (f: number) => void): Promise<void> {
  const paint = roster(era).flatMap((d) => (d.kind === 'air' ? [loadAirSkin(d.id, q.levels.textures === 'low'), ...(CABINS.has(d.id) ? [loadCabin(d.id, q.levels.textures === 'low')] : [])] : []));
  const all = [...roster(era)].sort((a, b) => Number(a.kind === 'ground') - Number(b.kind === 'ground')).map((d) => fielded(d.id, climate)), shades = loadShades(era);
  for (const [i, id] of all.entries()) if (!built.has(id)) {
    if (getDef(id).kind === 'ground') await shades;
    build(id);
    part((i + 1) / all.length);
    await new Promise((r) => { setTimeout(r); });
  }
  part(1);
  await Promise.all(paint);
}
export function ahead(r: THREE.WebGLRenderer, q: Quality, era: Era): void {
  const quiet = (p: Promise<unknown>) => { p.catch(() => {}); };
  whenIdle(() => { prime(r, q, false); });
  whenIdle(() => { quiet(soilFor(q)); });
  whenIdle(() => { quiet(FxSystem.load(r, q)); });
  whenIdle(() => { quiet(loadPropAssets()); quiet(loadLeaves()); quiet(loadSkin()); quiet(loadMen(q.levels.textures === 'low')); });
  whenIdle(() => { void fetchNeeds(undefined, era, q); });
  whenIdle(noiseTexture);
  whenIdle(waveTexture);
  whenIdle(() => { void loadShades(era).then(() => { for (const { id } of roster(era)) whenIdle(() => { build(id); }); }); });
  for (const d of DECALS) whenIdle(() => { artTexture(d.id); });
}
