import { Vector3 } from 'three';
import type { BattleMap, MapProp, PropHit, PropKind } from './types.ts';
import type { Climate, MapId } from '../core/types/ids.ts';
import type { Crater } from '../core/types/state.ts';
import type { SurfaceKind } from '../core/types/events.ts';
import { mapInfo } from './maps/list.ts';
import { FAR, bspline, clamp, smooth, type Pt } from './terrain/grid.ts';
import { CROP_STEP, Ground, type Splat } from './terrain/ground.ts';
import type { IceSheet } from './terrain/ice.ts';
import { KINDS } from './props/kinds.ts';
import { Ledges, type Ledge } from './terrain/ledges.ts';
import { loadRecipe } from './maps/index.ts';
import { Nav, type NavInput } from './nav.ts';
import { holdsOf } from './props/holds.ts';
import type { Hole } from './structures/holes.ts';
import { hash2 } from './terrain/noise.ts';
import { Plan, ROADS, roadKind, type Bore, type Road, type Runway } from './design/plan.ts';
import { PropGrid } from './props/proptree.ts';
import { TerrainRay } from './terrain/raycast.ts';
import type { MapDesign, MapRecipe } from './design/recipe.ts';
import { Terrain } from './terrain/relief.ts';
import { Scatter, type Deck } from './design/scatter.ts';
import { loosen } from './props/yield.ts';
import { floorCells, floorKey } from './structures/place.ts';

export interface TerrainSource {
  core: { n: number; cell: number; half: number; data: Float32Array };
  coarse: { n: number; cell: number; half: number; data: Float32Array };
  roads: Road[];
  decks: Deck[];
  bridges: Deck[];
  bores: readonly Bore[];
  runways: Runway[];
  splat: Splat;
  fieldAngle: number;
  roadMap: Uint8Array;
  forest(x: number, z: number): number;
  grass(x: number, z: number): number;
  crop(x: number, z: number): number;
  road(x: number, z: number): boolean;
  rows(x: number, z: number): number;
  scenery: Float32Array;
  sceneryKinds: PropKind[];
  shore(x: number, z: number): number;
  flow(x: number, z: number): Pt;
  bind(destroyed: ReadonlySet<number>): void;
  ledges: readonly Ledge[];
  holesIn(id: number): readonly Hole[];
  origin(p: MapProp): MapProp;
  fallen(id: number): boolean;
  readonly fell: number;
  deckAt(x: number, z: number, y: number): MapProp | null;
  raised(x: number, z: number): { y: number; x: number; z: number } | null;
  undress(): void;
  reopen(x: number, z: number, r: number, destroyed: ReadonlySet<number>): void;
}
export type GameMap = BattleMap & TerrainSource;

const NONE: ReadonlySet<number> = new Set();
export const AFLOAT_M = 0.5;
const SOILS: readonly SurfaceKind[] = ['dirt', 'sand', 'road', 'rock', 'ice'], BASE = SOILS.length, FAR_ROCK = 8;
const DECK_CELL = 32, STILL: Pt = { x: 0, z: 0 };

class World implements BattleMap, TerrainSource {
  readonly id: MapId;
  readonly climate: Climate;
  readonly seed: number;
  readonly airHalf: number;
  readonly groundHalf: number;
  readonly waterLevel: number;
  readonly zones: BattleMap['zones'];
  readonly spawns: BattleMap['spawns'];
  readonly props: MapProp[];
  readonly buildings: Scatter['buildings'];
  readonly ice: IceSheet | null;
  private floors: Set<number> | null = null;
  readonly core: TerrainSource['core'];
  readonly coarse: TerrainSource['coarse'];
  readonly roads: Road[];
  readonly decks: Deck[];
  readonly bridges: Deck[];
  readonly bores: readonly Bore[];
  readonly runways: Runway[];
  readonly splat: Splat;
  readonly fieldAngle: number;
  readonly roadMap: Uint8Array;
  scenery: Float32Array;
  readonly sceneryKinds: PropKind[];
  private readonly base: SurfaceKind;
  private readonly D: MapDesign;
  private readonly ground: Ground;
  private readonly rays: TerrainRay;
  private readonly grid: PropGrid;
  private readonly nav: Nav;
  private readonly ways: NavInput;
  private frail: Nav | null = null;
  readonly holds: BattleMap['holds'];
  private readonly h: Float32Array;
  private readonly n: number;
  private readonly cell: number;
  private readonly half: number;
  readonly ledges: readonly Ledge[];
  private readonly banks: Ledges;
  private readonly tunnels: boolean;
  private readonly soil: Uint8Array;
  private readonly deckCells: (Deck[] | undefined)[] = [];
  private readonly deckN: number;
  private gone: ReadonlySet<number> = NONE;
  private readonly intact = new Map<number, [height: number, scorch: number]>();
  private readonly rerouted = new Map<string, [x: number, z: number, r: number]>();
  constructor(id: MapId, recipe: MapRecipe, plan: Plan, D: MapDesign, t: Terrain, ground: Ground, s: Scatter, scenery: Float32Array) {
    this.id = id;
    this.climate = mapInfo(id).climate;
    this.seed = plan.seed;
    this.airHalf = plan.size.air;
    this.groundHalf = plan.size.ground;
    this.waterLevel = recipe.water;
    this.base = recipe.base ?? 'grass';
    this.zones = plan.zones;
    this.spawns = plan.spawns;
    this.props = s.props;
    this.buildings = s.buildings;
    this.ice = s.ice;
    this.D = D;
    this.h = t.core;
    this.n = t.g.n;
    this.cell = t.g.cell;
    this.half = t.g.half;
    this.core = { ...t.g, data: t.core };
    this.coarse = { ...FAR, data: t.coarse };
    this.roads = plan.roads;
    this.decks = s.decks;
    this.tunnels = s.decks.some((d) => d.prop.kind === 'tunnel');
    this.banks = s.ledges;
    this.ledges = s.ledges.list;
    this.bridges = s.decks.filter((d) => d.prop.kind === 'bridge');
    this.bores = plan.bores;
    this.runways = plan.runways;
    this.splat = ground.splat;
    this.soil = soilOf(ground.splat);
    this.fieldAngle = plan.fieldAngle;
    this.roadMap = t.roadMap;
    this.scenery = scenery;
    this.sceneryKinds = D.scenery?.kinds ?? [];
    this.ground = ground;
    this.rays = new TerrainRay(t.core, t.g, t.coarse);
    this.deckN = Math.ceil((2 * this.half) / DECK_CELL);
    for (const d of this.decks) {
      const r = Math.hypot(d.length, d.width) / 2, a = (v: number) => clamp(Math.floor((v + this.half) / DECK_CELL), 0, this.deckN - 1);
      for (let j = a(d.z - r); j <= a(d.z + r); j++) for (let i = a(d.x - r); i <= a(d.x + r); i++) (this.deckCells[j * this.deckN + i] ??= []).push(d);
    }
    for (const p of this.props) if (p.kind === 'rock') p.variant = (p.variant % 5) + (this.surface(p.x, p.z) === 'grass' ? 5 : 0);
    this.grid = new PropGrid(this.props);
    this.ways = {
      size: plan.size, g: t.g, core: t.core, roadMap: t.roadMap, water: recipe.water, base: this.base, wood: (x, z) => ground.woodAt(x, z),
      props: this.props, decks: this.decks, buildings: s.buildings, near: (x, z, r, out) => this.grid.query(x, z, r, out), height: (x, z, y) => this.height(x, z, y),
    };
    this.nav = new Nav(this.ways);
    this.holds = holdsOf(this);
  }
  bind(destroyed: ReadonlySet<number>): void { this.gone = destroyed; }
  fallen(id: number): boolean { return this.gone.has(id); }
  get fell(): number { return this.gone.size; }
  private deck(x: number, z: number, y: number) {
    const list = this.deckCells[((z + this.half) / DECK_CELL | 0) * this.deckN + ((x + this.half) / DECK_CELL | 0)];
    if (!list) return null;
    let best: Deck | null = null;
    for (const d of list) {
      if (d.deckY > y + 1.5 || (best && best.deckY >= d.deckY)) continue;
      const dx = x - d.x, dz = z - d.z, c = Math.cos(d.yaw), s = Math.sin(d.yaw);
      if (Math.abs(dx * c - dz * s) <= d.length / 2 && Math.abs(dx * s + dz * c) <= d.width / 2 && !this.gone.has(d.prop.id)) best = d;
    }
    return best;
  }
  raised(x: number, z: number) {
    const d = this.tunnels ? this.deck(x, z, Infinity) : null;
    if (d?.prop.kind === 'tunnel') {
      const c = Math.cos(d.yaw), s = Math.sin(d.yaw), w = (x - d.x) * s + (z - d.z) * c, on = (w < 0 ? -1 : 1) * d.width - 2 * w;
      return { y: d.deckY, x: x + on * s, z: z + on * c };
    }
    const from = { x, z }, y = this.banks.empty ? 0 : this.banks.earth(x, z, Infinity, this.bare, this.gone, from);
    return from.x === x && from.z === z ? null : { y, ...from };
  }
  deckAt(x: number, z: number, y: number) {
    if (Math.abs(x) >= this.half || Math.abs(z) >= this.half) return null;
    const d = this.deck(x, z, y), h = this.bare(x, z);
    return d && d.deckY > h ? d.prop : this.ice && this.ice.y - h > AFLOAT_M ? this.floe(x, z, y) : null;
  }
  private floe(x: number, z: number, y: number) { return this.ice && this.ice.y <= y + 1.5 ? this.ice.carries(x, z, this.gone) : null; }
  private readonly bare = (x: number, z: number) => {
    const n = this.n, fx = (x + this.half) / this.cell, fz = (z + this.half) / this.cell;
    if (!(fx >= 0 && fz >= 0 && fx < n - 1 && fz < n - 1)) return bspline(this.coarse.data, FAR, x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i, d = this.h;
    return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + n] * (1 - u) + d[o + n + 1] * u) * v;
  };
  private bore(x: number, z: number, y: number) {
    for (const b of this.bores) {
      if (y >= b.y + b.high) continue;
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = dx * c - dz * s;
      if (u >= 0 && u <= b.length && Math.abs(dx * s + dz * c) <= b.half) return b;
    }
    return null;
  }
  height(x: number, z: number, y = Infinity) {
    const b = this.bore(x, z, y);
    if (b) return b.y;
    const h = !this.banks.empty ? this.banks.height(x, z, y, this.bare, this.gone) : this.bare(x, z);
    if ((!this.decks.length && !this.ice) || Math.abs(x) >= this.half || Math.abs(z) >= this.half) return h;
    const d = this.deck(x, z, y);
    return d && d.deckY > h ? d.deckY : this.ice && this.ice.y > h && this.floe(x, z, y) ? this.ice.y : h;
  }
  normal(x: number, z: number, out: Vector3, y = Infinity) {
    return out.set(this.height(x - 1, z, y) - this.height(x + 1, z, y), 2, this.height(x, z - 1, y) - this.height(x, z + 1, y)).normalize();
  }
  private onRunway(x: number, z: number, margin: number) {
    for (const r of this.runways) {
      const dx = x - r.x, dz = z - r.z, reach = (r.length + r.width) / 2 + Math.abs(r.apron ?? 0) + 245 + margin;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw), u = dx * c - dz * s, v = Math.abs(dx * s + dz * c);
      if (Math.abs(u) < r.width / 2 + margin && v < r.length / 2 + margin) return true;
      if (r.apron && u * r.apron > 0 && Math.abs(u) < Math.abs(r.apron) + 30 + margin && v < 215 + margin) return true;
    }
    return false;
  }
  surface(x: number, z: number, y = Infinity) {
    const n = this.n, i = Math.round((x + this.half) / this.cell), j = Math.round((z + this.half) / this.cell);
    if (this.onRunway(x, z, 0)) return 'concrete';
    if (this.bore(x, z, y)) return 'dirt';
    if (i < 0 || j < 0 || i >= n || j >= n) {
      const h = this.bare(x, z);
      return h < this.waterLevel ? 'water' : this.soil[this.farAt(x, z)] & FAR_ROCK ? 'rock' : this.base;
    }
    const p = this.decks.length || this.ice ? this.deckAt(x, z, y) : null;
    if (p) { const k = KINDS[p.kind].surface; return k === 'concrete' ? 'road' : k; }
    const o = j * n + i;
    if (this.h[o] < this.waterLevel - 0.08) return 'water';
    if (this.roadMap[o * 4 + 3] > 110) return 'dirt';
    const cls = this.roadMap[o * 4 + 2];
    if (cls && this.roadMap[o * 4 + 1] < 66) return ROADS[roadKind(cls)!].surface;
    const m = this.splat.n, k = this.cell / this.splat.cell;
    return SOILS[this.soil[Math.min(m - 1, Math.round(j * k)) * m + Math.min(m - 1, Math.round(i * k))] & 7] ?? this.base;
  }
  private rock(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    for (const b of this.bores) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = ox - b.x, z = oz - b.z, o = [x * c - z * s, oy - b.y, x * s + z * c], d = [dx * c - dz * s, dy, dx * s + dz * c], lo = [0, 0, -b.half], hi = [b.length, b.high, b.half];
      let from = 0, to = max, out = false;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo[k] || o[k] > hi[k]) to = -1; continue; }
        const p = (lo[k] - o[k]) / d[k], q = (hi[k] - o[k]) / d[k];
        from = Math.max(from, Math.min(p, q));
        if (Math.max(p, q) < to) { to = Math.max(p, q); out = k === 0 && d[0] < 0; }
      }
      if (from >= to) continue;
      const before = from > 0 ? this.rays.cast(ox, oy, oz, dx, dy, dz, from) : -1;
      if (before >= 0 || to >= max) return before;
      if (!out) return to;
      const after = this.rays.cast(ox + dx * to, oy + dy * to, oz + dz * to, dx, dy, dz, max - to);
      return after < 0 ? -1 : to + after;
    }
    return this.rays.cast(ox, oy, oz, dx, dy, dz, max);
  }
  raycastTerrain(from: Vector3, dir: Vector3, maxDist: number) {
    const t = this.rock(from.x, from.y, from.z, dir.x, dir.y, dir.z, maxDist), i = this.ice;
    if (i && dir.y < 0 && from.y > i.y) {
      const on = (i.y - from.y) / dir.y;
      if (on <= maxDist && (t < 0 || on < t) && i.carries(from.x + dir.x * on, from.z + dir.z * on, this.gone)) return on;
    }
    if (t <= 0 || dir.y >= -1e-3 || this.banks.empty) return t;
    const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
    if (this.bore(x, z, y)) return t;
    const sunk = this.banks.height(x, z, Infinity, this.bare, this.gone) - y;
    return sunk > 0.05 ? Math.max(0, t + sunk / dir.y) : t;
  }
  raycastProps(from: Vector3, dir: Vector3, maxDist: number, destroyed: ReadonlySet<number>, through: boolean | 'soft' = false): PropHit | null {
    const t = this.grid.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, maxDist, destroyed, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal(), leaves: this.grid.leaves };
  }
  visible(from: Vector3, to: Vector3, destroyed: ReadonlySet<number> = NONE): boolean {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, l = Math.hypot(dx, dy, dz);
    if (l < 1) return true;
    const x = dx / l, y = dy / l, z = dz / l, m = l - 0.6;
    return this.rock(from.x, from.y, from.z, x, y, z, m) < 0 && this.grid.cast(from.x, from.y, from.z, x, y, z, m, destroyed, 2) < 0;
  }
  queryProps(x: number, z: number, r: number, out: MapProp[]) { return this.grid.query(x, z, r, out); }
  applyCrater(c: Crater) {
    if (c.wall) { this.grid.holes.cut(c, this); return; }
    if (c.shift) { const { id, ...to } = c.shift; this.shove(this.props[id], { x: c.x, z: c.z, ...to }); return; }
    if (c.depth === 0) { this.ice?.holes.push(c); return; }
    const { n, cell, half, h } = this, R = c.radius * 1.7, m = this.roadMap;
    const i0 = Math.max(0, Math.ceil((c.x - R + half) / cell)), i1 = Math.min(n - 1, Math.floor((c.x + R + half) / cell));
    const j0 = Math.max(0, Math.ceil((c.z - R + half) / cell)), j1 = Math.min(n - 1, Math.floor((c.z + R + half) / cell));
    if (i0 > i1 || j0 > j1) return;
    const heap = c.depth < 0;
    if (heap) this.banks.bury(c.x, c.z, c.radius);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const q = Math.hypot(i * cell - half - c.x, j * cell - half - c.z) / c.radius, o = j * n + i;
        if (q > (heap ? 1 : 1.7)) continue;
        if (!this.intact.has(o)) this.intact.set(o, [h[o], m[o * 4 + 3]]);
        const wob = 0.82 + 0.36 * hash2(i, j, this.seed);
        if (heap) {
          h[o] -= c.depth * (1 - q * q) * wob;
          m[o * 4 + 3] = Math.max(m[o * 4 + 3], 200 * (1 - smooth(0.7, 1, q)));
          continue;
        }
        if (q < 1) h[o] -= c.depth * (1 - q * q) * wob;
        h[o] += c.depth * 0.24 * smooth(0.62, 1, q) * (1 - smooth(1, 1.7, q)) * wob;
        m[o * 4 + 3] = Math.max(m[o * 4 + 3], 255 * (1 - smooth(0.85, 1.7, q)));
      }
    }
    this.rays.refresh(i0, j0, i1, j1);
  }
  private readonly moved = new Map<MapProp, Pick<MapProp, 'x' | 'y' | 'z' | 'yaw' | 'lean'>>();
  private shove(p: MapProp, to: Pick<MapProp, 'x' | 'y' | 'z' | 'yaw' | 'tip' | 'lean'>) {
    if (!this.moved.has(p)) this.moved.set(p, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, lean: p.lean });
    Object.assign(p, to);
    this.grid.move(p);
  }
  origin(p: MapProp): MapProp { return { ...p, ...this.moved.get(p), ...(this.moved.has(p) ? { tip: undefined } : {}) }; }
  strayed(p: MapProp, x: number, z: number) { const from = this.moved.get(p) ?? p; return Math.hypot(x - from.x, z - from.z); }
  holesIn(id: number): readonly Hole[] { return this.grid.holes.in(id); }
  clearCraters(): void {
    if (this.ice) this.ice.holes.length = 0;
    this.grid.holes.clear();
    for (const [p, from] of this.moved) { Object.assign(p, from, { tip: undefined }); this.grid.move(p); }
    this.moved.clear();
    this.level();
    for (const [x, z, r] of this.rerouted.values()) { this.nav.refresh(x, z, r, NONE); this.frail?.refresh(x, z, r, NONE); }
    this.rerouted.clear();
  }
  private level() {
    if (!this.intact.size) return;
    const n = this.n;
    let i0 = n, j0 = n, i1 = 0, j1 = 0;
    for (const [o, [height, scorch]] of this.intact) {
      const i = o % n, j = (o - i) / n;
      this.h[o] = height;
      this.roadMap[o * 4 + 3] = scorch;
      i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
    this.intact.clear();
    this.banks.clean();
    this.rays.refresh(i0, j0, i1, j1);
  }
  private way(frail?: boolean) {
    if (!frail) return this.nav;
    if (!this.frail) { this.frail = new Nav(this.ways, true); for (const [x, z, r] of this.rerouted.values()) this.frail.refresh(x, z, r, this.gone); }
    return this.frail;
  }
  findPath(fromX: number, fromZ: number, toX: number, toZ: number, fromY?: number, frail?: boolean): { x: number; z: number }[] { return this.way(frail).path(fromX, fromZ, toX, toZ, fromY); }
  open(fromX: number, fromZ: number, toX: number, toZ: number, frail?: boolean) { return this.way(frail).line(fromX, fromZ, toX, toZ) < Infinity; }
  reopen(x: number, z: number, r: number, destroyed: ReadonlySet<number>) {
    this.rerouted.set(`${x},${z},${r}`, [x, z, r]);
    this.nav.refresh(x, z, r, destroyed);
    this.frail?.refresh(x, z, r, destroyed);
  }
  private farAt(x: number, z: number) {
    const n = this.splat.n, i = clamp(Math.round(((x + FAR.half) / (2 * FAR.half)) * (n - 1)), 0, n - 1), j = clamp(Math.round(((z + FAR.half) / (2 * FAR.half)) * (n - 1)), 0, n - 1);
    return j * n + i;
  }
  private farTexel(x: number, z: number, channel: number) { return this.splat.data[(3 * this.splat.n ** 2 + this.farAt(x, z)) * 4 + channel]; }
  undress() {
    this.splat.data = new Uint8Array(0);
    this.scenery = new Float32Array(0);
  }
  forest(x: number, z: number) {
    if (this.onRunway(x, z, 12)) return 0;
    return Math.abs(x) < this.half && Math.abs(z) < this.half ? this.ground.woodAt(x, z) : this.farTexel(x, z, 0) / 255;
  }
  grass(x: number, z: number) {
    if (this.onRunway(x, z, 8) || (this.floors ??= floorCells(this.buildings ?? [], this.cell)).has(floorKey(x, z, this.cell))) return 0;
    if (Math.abs(x) >= this.half - 2 || Math.abs(z) >= this.half - 2) return this.bare(x, z) < this.waterLevel + 0.4 ? 0 : (1 - this.forest(x, z)) * (1 - this.farTexel(x, z, 3) / 255);
    const i = Math.round((x + this.half) / this.cell), j = Math.round((z + this.half) / this.cell), o = (j * this.n + i) * 4;
    if ((this.roadMap[o + 2] > 0 && this.roadMap[o + 1] < 70) || this.roadMap[o + 3] > 90) return 0;
    const n = this.splat.n, q = (Math.round((z + this.half) / this.splat.cell) * n + Math.round((x + this.half) / this.splat.cell)) * 4;
    return this.splat.data[2 * n * n * 4 + q + 3] / 255;
  }
  road(x: number, z: number) {
    const i = Math.round((x + this.half) / this.cell), j = Math.round((z + this.half) / this.cell), o = (j * this.n + i) * 4;
    return i >= 0 && j >= 0 && i < this.n && j < this.n && this.roadMap[o + 2] > 0 && this.roadMap[o + 1] < 66;
  }
  crop(x: number, z: number) {
    if (Math.abs(x) >= this.half - 2 || Math.abs(z) >= this.half - 2) return 0;
    const n = this.splat.n, L = n * n * 4, q = (Math.round((z + this.half) / this.splat.cell) * n + Math.round((x + this.half) / this.splat.cell)) * 4;
    return this.splat.data[L + q + 2] > 120 ? Math.round(this.splat.data[4 * L + q + 3] / CROP_STEP) : 0;
  }
  rows(x: number, z: number) {
    if (this.D.rows) return this.D.rows(x, z);
    const n = this.splat.n, i = clamp(Math.round((x + this.half) / this.splat.cell), 0, n - 1), j = clamp(Math.round((z + this.half) / this.splat.cell), 0, n - 1);
    return -this.fieldAngle - (((this.splat.data[2 * n * n * 4 + (j * n + i) * 4] / 255) * 7.31) % 1 > 0.5 ? Math.PI / 2 : 0);
  }
  shore(x: number, z: number) { return this.D.shore ? this.D.shore(x, z) : Infinity; }
  flow(x: number, z: number) { return this.D.flow ? this.D.flow(x, z) : STILL; }
}

function soilOf({ n, data: d }: Splat) {
  const out = new Uint8Array(n * n), L = n * n * 4;
  for (let o = 0, q = 0; o < out.length; o++, q += 4) {
    const here = d[4 * L + q + 2] > 120 ? 4 : d[L + q + 3] > 120 ? 3 : d[4 * L + q + 1] > 120 ? 2 : d[q + 3] > 150 || d[4 * L + q] > 120 ? 1 : d[L + q] > 130 ? 2 : d[q + 1] > 120 || d[L + q + 1] > 120 || d[q + 2] > 190 ? 0 : BASE;
    out[o] = here | (d[3 * L + q + 3] > 120 ? FAR_ROCK : 0);
  }
  return out;
}
function scenery(D: MapDesign, t: Terrain, ground: Ground, plan: Plan): Float32Array {
  const S = D.scenery, out: number[] = [], seed = plan.seed, from = plan.size.ground + 54;
  if (!S) return new Float32Array(0);
  const n = Math.floor((2 * S.half) / S.step), H = (x: number, z: number) => t.height(x, z);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -S.half + (i + hash2(i, j, seed + 40)) * S.step, z = -S.half + (j + hash2(i, j, seed + 41)) * S.step, e = Math.max(Math.abs(x), Math.abs(z));
      if (e < from || hash2(i, j, seed + 42) > 1 - 0.75 * smooth(from + 650, S.half, e)) continue;
      const y = H(x, z), slope = Math.hypot(H(x + 12, z) - y, H(x, z + 12) - y) / 12;
      if (y < t.water + 2 || hash2(i, j, seed + 43) > (e < t.g.half ? ground.woodAt(x, z) : ground.woodFar(x, z, y, slope))) continue;
      const k = S.pick(x, z, y, hash2(i, j, seed + 44));
      if (k >= 0) out.push(x, y, z, 0.8 + 0.6 * hash2(i, j, seed + 45), k);
    }
  }
  return new Float32Array(out);
}

/** Same id and seed, same map, in the browser and in Node. */
export async function createMap(id: MapId, seed: number, onProgress?: (label: string, f: number) => void): Promise<GameMap> {
  return buildMap(id, await loadRecipe(id), seed, onProgress);
}
export async function buildMap(id: MapId, recipe: MapRecipe, seed: number, onProgress?: (label: string, f: number) => void): Promise<GameMap> {
  const tick = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
  const step = async (label: string, f: number) => { onProgress?.(label, f); await tick(); };
  await step('Surveying terrain', 0.02);
  const plan = new Plan(seed, recipe.size), D = recipe.design(plan), t = new Terrain(plan, D, recipe.water);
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
  const map = new World(id, recipe, plan, D, t, s.g, s, scenery(D, t, s.g, plan));
  onProgress?.('Ready', 1);
  return map;
}
