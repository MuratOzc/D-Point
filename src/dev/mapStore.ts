import type { MapId } from '../core/types/ids.ts';
import type { MapDesign } from '../world/design/recipe.ts';
import { MAPS } from '../world/maps/list.ts';
import { loadRecipe } from '../world/maps/index.ts';
import { Nav } from '../world/nav.ts';
import { Ground } from '../world/terrain/ground.ts';
import { Terrain } from '../world/terrain/relief.ts';

export type Numbers = Float32Array | Uint8Array | Uint32Array;
export interface Shelf { readonly writing: boolean; save(name: string, list: readonly Numbers[]): void; load(name: string, list: readonly Numbers[]): void; finish(): void; }

/** From now on the slow parts of every map come from what `open` finds, or go there. */
export async function shelve(open: (id: MapId, seed: number) => Promise<Shelf | null>): Promise<void> {
  const ids = new WeakMap<MapDesign, MapId>(), entries = new WeakMap<Float32Array, Shelf>();
  for (const { id } of MAPS) {
    const recipe = await loadRecipe(id), { design } = recipe;
    recipe.design = (plan) => { const D = design(plan); ids.set(D, id); return D; };
  }
  const T = Terrain.prototype, G = Ground.prototype, N = Nav.prototype;
  const far = T['buildCoarse'], mid = T['buildMid'], core = T['buildCore'], carve = T['carve'], stamp = T['stampRoads'], cover = G.build, paint = N['paint'], link = N['link'];
  const state = (t: Terrain): Uint32Array => new Uint32Array([t['rng']['s']]);
  const resume = (t: Terrain, e: Shelf, name: string) => { const s = new Uint32Array(1); e.load(`${name}-rng`, [s]); t['rng']['s'] = s[0]; };
  const stored = (at: Float32Array): Shelf | null => { const e = entries.get(at); return e && !e.writing ? e : null; };

  T['buildCoarse'] = async function (this: Terrain, ...a) {
    const id = ids.get(this['D']), e = id ? await open(id, this.plan.seed) : null;
    if (!e) return far.apply(this, a);
    entries.set(this.core, e);
    if (e.writing) { await far.apply(this, a); e.save('far', [this.coarse]); e.save('far-rng', [state(this)]); } else { e.load('far', [this.coarse]); resume(this, e, 'far'); }
  };
  T['buildMid'] = function (this: Terrain, ...a) { return stored(this.core) ? { h: this.core, g: this.g } : mid.apply(this, a); };
  T['buildCore'] = function (this: Terrain, ...a) {
    const e = entries.get(this.core);
    if (e && !e.writing) { e.load('core', [this.core]); resume(this, e, 'core'); return; }
    core.apply(this, a);
    if (e) { e.save('core', [this.core]); e.save('core-rng', [state(this)]); }
  };
  T['carve'] = function (this: Terrain, ...a) { if (!stored(this.core)) carve.apply(this, a); };
  T['stampRoads'] = function (this: Terrain, ...a) {
    const e = entries.get(this.core);
    if (e && !e.writing) { e.load('roads', [this.core, this.roadMap]); return; }
    stamp.apply(this, a);
    if (e) e.save('roads', [this.core, this.roadMap]);
  };
  G.build = function (this: Ground, ...a) {
    const e = entries.get(this['T'].core);
    if (e && !e.writing) { e.load('cover', [this.splat.data]); return; }
    cover.apply(this, a);
    if (e) e.save('cover', [this.splat.data]);
  };
  N['paint'] = function (this: Nav, ...a) {
    const e = entries.get(this['q'].core);
    if (e && !e.writing) { e.load('cost', [this.cost]); return; }
    paint.apply(this, a);
    if (e) e.save('cost', [this.cost]);
  };
  N['link'] = function (this: Nav, ...a) {
    const { core } = this['q'], e = entries.get(core), graph = [this['rx'], this['rz'], this['edge']];
    if (e && !e.writing) e.load('graph', graph); else link.apply(this, a);
    if (!e) return;
    if (e.writing) e.save('graph', graph);
    entries.delete(core);
    e.finish();
  };
}
