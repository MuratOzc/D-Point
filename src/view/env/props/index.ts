import * as THREE from 'three';
import type { Crater, VehicleState } from '../../../core/types/state.ts';
import type { MapProp } from '../../../world/types.ts';
import type { SimEvent } from '../../../core/types/events.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { atOnce, type Pieces } from '../../gpu/pieces.ts';
import { heftOf } from '../../../world/props/heft.ts';
import type { GameMap } from '../../../world/map.ts';
import type { BuildingShape } from '../../../world/structures/types.ts';
import { skinTo } from '../../../world/props/shape.ts';
import { at, type Quality } from '../../gpu/quality.ts';
import type { Landed } from '../houses/falls.ts';
import { loadCuts } from '../houses/cuts.ts';
import { FITTED, loadFittings } from '../houses/fittings.ts';
import { Houses } from '../houses/index.ts';
import { lookOf, type Extras } from '../maps/index.ts';
import { loadPropAssets, shared } from './assets.ts';
import { aheadBaked, loadBaked } from './baked.ts';
import { Forest } from '../plants/forest.ts';
import { Field } from './field.ts';
import { Grass } from '../plants/grass.ts';
import { Outlying } from './outlying.ts';
import { Structures } from './structures.ts';
import { Trample } from '../plants/trample.ts';
import { TREE_KINDS, loadPlants, loadedPlants } from '../plants/treeGeom.ts';
import { Undergrowth } from '../plants/undergrowth.ts';
import { SkyCover, covers, rock } from '../sky/cover.ts';
import { invalidateStaticShadows } from '../sky/csm.ts';

async function loadHouses(shapes: readonly BuildingShape[], low: boolean) {
  await Promise.all([loadCuts(low ? shapes : shapes.filter((s) => !FITTED.includes(s.name)), low), loadFittings(shapes).then(() => loadCuts(shapes, low))]);
}

interface Large { forest: Forest; houses: Houses; structures: Structures; }
function* large(map: GameMap, q: Quality): Pieces<Large> {
  const far = at(q, 'distance'), made: Partial<Large> = {};
  let whole = false;
  try {
    const forest = made.forest = new Forest(map.props.filter((p) => TREE_KINDS.has(p.kind)), map, far);
    yield;
    const houses = made.houses = new Houses(map.buildings ?? [], far, (x, z, y) => map.height(x, z, y), map.id);
    yield;
    const structures = made.structures = new Structures(map, far, (p, dir) => houses.burst(p, dir));
    yield;
    whole = true;
    return { forest, houses, structures };
  } finally { if (!whole) for (const x of Object.values(made)) x.dispose(); }
}

export class PropsView {
  static ahead(map: GameMap, q: Quality): Promise<unknown> { return Promise.all([loadPlants(map, at(q, 'textures')), aheadBaked(map, at(q, 'textures')), loadHouses((map.buildings ?? []).map((b) => b.shape), at(q, 'distance').tier === 'low')]); }
  static *pieces(map: GameMap, q: Quality): Pieces<PropsView> { return new PropsView(map, q, yield* large(map, q)); }
  static load(map: GameMap, q: Quality): Promise<unknown> { return Promise.all([loadPlants(map, at(q, 'textures')), loadPropAssets(q), loadBaked(map, at(q, 'textures')), loadHouses((map.buildings ?? []).map((b) => b.shape), at(q, 'distance').tier === 'low')]); }
  readonly group = new THREE.Group();
  private readonly forest: Forest;
  private readonly structures: Structures;
  private readonly houses: Houses;
  private readonly map: GameMap;
  private readonly field: Field;
  private readonly trample: Trample;
  private readonly tramples: boolean;
  private readonly grass: Grass;
  private readonly undergrowth: Undergrowth;
  private readonly outlying: Outlying;
  private readonly extras: Extras | undefined;
  private readonly cover: SkyCover | null;
  private readonly rock: THREE.Mesh | null;
  private readonly heaps = new Set<Crater>();
  private readonly near: MapProp[] = [];
  private baked = false;
  constructor(map: GameMap, q: Quality, { forest, houses, structures } = atOnce(large(map, q))) {
    const far = at(q, 'distance'), low = at(q, 'grass');
    this.forest = forest;
    this.houses = houses;
    this.structures = structures;
    this.map = map;
    this.field = new Field(map);
    this.trample = new Trample(map);
    this.tramples = q.grass > 0 || map.id === 'snow';
    this.grass = new Grass(map, low, this.field, this.trample, lookOf(map.id).grass);
    this.undergrowth = new Undergrowth(map, low, this.field, this.trample, loadedPlants().herbs);
    this.group.add(this.forest.group, this.structures.group, this.houses.group, this.grass.group, this.undergrowth.group);
    this.outlying = new Outlying(map.wide.houses, map.id === 'desert');
    this.group.add(this.outlying.group);
    this.rock = rock(map.decks.map((d) => d.prop));
    if (this.rock) this.group.add(this.rock);
    this.cover = q.levels.shadows === 'low' ? null : new SkyCover(q.levels.shadows, { gather: (x, z, reach) => [...this.structures.gather(x, z, reach), ...houses.shells, ...(this.rock ? [this.rock] : [])], release: () => { this.structures.release(); } }, (x, z, y) => map.height(x, z, y));
    if (this.cover) this.group.add(this.cover.hook);
    this.extras = lookOf(map.id).extras?.({ map, quality: far });
    if (this.extras) this.group.add(this.extras.object);
  }
  *uploads(renderer: THREE.WebGLRenderer): Pieces<void> {
    yield* this.forest.uploads(renderer);
    yield* this.undergrowth.uploads(renderer);
    yield* this.structures.uploads(renderer);
    yield;
    yield* this.houses.uploads(renderer);
  }
  update(camera: THREE.PerspectiveCamera, dt: number, renderer: THREE.WebGLRenderer, vehicles: Iterable<VehicleState> = []) {
    if (!this.baked) { this.baked = true; this.forest.bake(renderer); }
    shared.uEye.value.copy(camera.position);
    this.forest.update(camera, dt);
    this.structures.update(camera, dt, renderer, vehicles);
    this.extras?.update?.(camera, dt);
    atOnce(this.houses.uploads(renderer));
    this.houses.update(camera, dt, vehicles);
    this.cover?.update(camera, dt);
    if (this.tramples) {
      this.trample.update(camera.position, dt, vehicles);
      this.trample.draw(renderer);
    }
    this.field.update(camera);
    this.grass.update(camera);
    this.undergrowth.update(camera);
  }
  expect(camera: THREE.PerspectiveCamera) { this.undergrowth.expect(camera); }
  onEvent(e: SimEvent) {
    if (e.t === 'prop') this.destroy(e.propId, e.dir);
    else if (e.t === 'crater') this.pit(e.crater);
    else if (e.t === 'ruins') { for (const id of e.props) this.destroy(id, null); for (const c of e.craters) this.pit(c, true); }
    else if (e.t === 'impact') this.jar(e);
    else if (e.t === 'shot') { if (this.tramples) this.trample.shot(e.pos, e.dir, e.shell.caliberMm); }
    else if (e.t === 'explosion' && e.surface !== 'air') { if (this.tramples) this.trample.blast(e.pos[0], e.pos[2], Math.min(120, 0.8 + 2.3 * Math.cbrt(e.tntKg)), true); }
  }
  private pit(c: Crater, old = false) {
    if (c.wall) { invalidateStaticShadows(); const p = this.map.props[c.wall.id]; if (p?.part) this.houses.pierce(c, p, (id) => this.map.holesIn(id), old); return; }
    if (c.shift) { invalidateStaticShadows(); this.shift(c, old); return; }
    this.field.refresh(c.x, c.z, c.radius * 1.7 + 3);
    this.undergrowth.clear(c.x, c.z, c.radius * 1.15);
    this.heap(c);
    this.houses.shake(c.x, c.z, c.radius * 1.2);
    this.structures.relay(c.x, c.z, c.radius * 1.2);
  }
  private shift({ x, z, shift }: Crater, old: boolean) {
    const p = this.map.props[shift!.id];
    if (!p) return;
    this.structures.shift(p, old);
    this.trample.blast(x, z, Math.min(p.half[0], p.half[2]) + 0.4, true);
  }
  private jar({ pos: [x, y, z], dir, shell }: Extract<SimEvent, { t: 'impact' }>) {
    for (const p of this.map.queryProps(x, z, 0.4, this.near)) {
      if (p.part || p.floe || !this.structures.has(p.id) || this.map.fallen(p.id) || skinTo(p, x, y, z) > 0.25) continue;
      this.structures.struck(p.id, (0.05 * shell.massKg * shell.velocity) / (1000 * (heftOf(p) || Math.max(0.4, 0.5 * p.crushT))), dir[0], dir[2]);
      return;
    }
  }
  private heap(c: Crater) {
    if (c.depth >= 0 || this.heaps.has(c)) return;
    this.heaps.add(c);
    this.houses.heap(c, this.map.queryProps(c.x, c.z, 1, []).find((p) => p.deck && this.map.fallen(p.id)) ?? null);
  }
  private destroy(id: number, dir: V3 | null) {
    invalidateStaticShadows();
    const p = this.map.props[id];
    if (p) this.extras?.onLost?.(p);
    if (p && !this.forest.has(id) && covers(p, this.map.height(p.x, p.z, -Infinity))) this.cover?.broken(p.x, p.z);
    if (p?.part) this.houses.destroy(p, dir); else if (this.forest.has(id)) this.forest.fell(id, dir); else {
      this.structures.destroy(id, dir);
      if (p?.deck) this.houses.shake(p.x, p.z, Math.hypot(p.half[0], p.half[2]));
    }
    if (p) this.structures.relay(p.x, p.z, Math.hypot(p.half[0], p.half[2]) + 1);
    if (p?.kind === 'terrace' || p?.kind === 'tunnel') this.field.refresh(p.x, p.z, p.half[0] + 12);
  }
  get ready(): Promise<void> { return this.houses.ready; }
  set onLanded(f: Landed) { this.houses.onLanded = f; }
  sync(destroyed: ReadonlySet<number>, craters: readonly Crater[]) {
    for (const id of destroyed) this.destroy(id, null);
    for (const c of craters) if (c.wall || c.shift) this.pit(c, true); else this.heap(c);
  }
  get stats() { return { ...this.forest.stats, ...this.structures.stats, ...this.houses.stats, ...this.grass.stats, ...this.undergrowth.stats }; }
  dispose() { this.group.removeFromParent(); this.extras?.dispose(); this.cover?.dispose(); this.rock?.geometry.dispose(); this.forest.dispose(); this.outlying.dispose(); this.structures.dispose(); this.houses.dispose(); this.grass.dispose(); this.undergrowth.dispose(); this.trample.dispose(); this.field.dispose(); }
}
