import type { MapId } from '../core/types/ids.ts';
import { Plan } from './design/plan.ts';
import type { MapRecipe } from './design/recipe.ts';
import { Scatter } from './design/scatter.ts';
import { plantScenery } from './design/scenery.ts';
import { layWide } from './design/wide.ts';
import { World, type GameMap, type MapParts } from './map.ts';
import { loadRecipe } from './maps/index.ts';
import { loosen } from './props/yield.ts';
import { Ground } from './terrain/ground.ts';
import { Terrain } from './terrain/relief.ts';

/** Same id, same map, in the browser and in Node. */
export async function createMap(id: MapId, onProgress?: (label: string, f: number) => void): Promise<GameMap> {
  return buildMap(id, await loadRecipe(id), onProgress);
}
export async function buildMap(id: MapId, recipe: MapRecipe, onProgress?: (label: string, f: number) => void): Promise<GameMap> {
  const map = new World(await partsOf(id, recipe, onProgress));
  onProgress?.('Ready', 1);
  return map;
}
export async function partsOf(id: MapId, recipe: MapRecipe, onProgress?: (label: string, f: number) => void): Promise<MapParts> {
  const tick = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
  const step = async (label: string, f: number) => { onProgress?.(label, f); await tick(); };
  await step('Surveying terrain', 0.02);
  const plan = new Plan(recipe.seed, recipe.size), D = recipe.design(plan), t = new Terrain(plan, D, recipe.water);
  await t.build(tick, (f) => onProgress?.(f < 0.5 ? 'Raising the land' : 'Laying the roads', f));
  const s = new Scatter(plan, D, t);
  await step('Building', 0.72);
  D.build(s);
  s.found();
  await step('Sowing the fields', 0.78);
  s.g = new Ground(t, D);
  s.g.build();
  await step('Planting', 0.86);
  D.dress(s);
  s.settle();
  loosen(s.props);
  await step('Plotting routes', 0.94);
  const { zones, spawns, roads, bores, runways, fieldAngle } = plan, { props, buildings, decks, ledges, ice } = s;
  return {
    id, seed: plan.seed, size: plan.size, water: recipe.water, base: recipe.base ?? 'grass', zones, spawns, roads: roads.map(({ sink: _, ...r }) => r), bores, runways, fieldAngle, props, buildings, decks, ledges, ice,
    core: t.core, coarse: t.coarse, roadMap: t.roadMap, splat: s.g.splat, wood: s.g.wood, scenery: plantScenery(D, t, s.g, plan), wide: layWide(D.wide, t, s.g, D.shore), sceneryKinds: D.scenery?.kinds ?? [], ways: { rows: D.rows, shore: D.shore, flow: D.flow },
  };
}
