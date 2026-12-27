import * as THREE from 'three';
import type { PropKind } from '../../../world/types.ts';
import type { GameMap } from '../../../world/map.ts';
import { choose } from '../../../world/props/models.ts';
import { AssetPack, picture, type Part, type Surface } from '../../gpu/assets.ts';
import type { Quality } from '../../gpu/quality.ts';
import { rests, type Pieces } from '../../gpu/pieces.ts';
import { squeezed, squeezing, type Fill } from '../../gpu/squeeze.ts';
import { surfaceLayer, type SurfaceLayer } from './assets.ts';
import { BARE } from './structMaterial.ts';

export interface BakedRow {
  mid: number; far: number; end: number;
  sheets?: number | readonly string[];
  topple?: true;
  quiet?: true;
  detail?: SurfaceLayer;
  bare?: true;
}
export const BAKED: Partial<Record<PropKind, BakedRow>> = {
  wall: { mid: 22, far: 60, end: 1100, sheets: ['mason_brick', 'mason_stone', 'mason_plaster', 'mason_concrete', 'mason_bits', 'mason_rubble', 'mason_timber'] },
  shard: { mid: 28, far: 75, end: 3000, sheets: ['mason_brick', 'mason_plaster', 'mason_concrete', 'mason_rooms', 'mason_bits', 'mason_rubble', 'mason_timber'] },
  stubwall: { mid: 25, far: 70, end: 1600, sheets: ['mason_brick', 'mason_plaster', 'mason_concrete', 'mason_rooms', 'mason_bits', 'mason_rubble', 'mason_timber'] },
  fence: { mid: 22, far: 60, end: 700, sheets: ['mason_timber'] },
  gate: { mid: 22, far: 60, end: 500, sheets: ['mason_timber'] },
  avfence: { mid: 35, far: 110, end: 2600, sheets: ['mason_timber'] },
  barricade: { mid: 30, far: 90, end: 900, sheets: ['mason_rubble', 'mason_timber', 'mason_bits'] },
  mudwall: { mid: 22, far: 60, end: 900, sheets: ['mason_mud', 'mason_plaster', 'mason_concrete', 'mason_timber', 'mason_bits'] },
  terrace: { mid: 30, far: 90, end: 1700, sheets: ['mason_stone', 'mason_plaster', 'mason_concrete', 'mason_bits'] },
  rebar: { mid: 22, far: 60, end: 600, sheets: ['mason_concrete', 'mason_timber', 'mason_bits', 'mason_rubble'] },
  bridge: { mid: 70, far: 240, end: 9000, sheets: ['mason_ashlar', 'mason_stone', 'mason_concrete', 'mason_steel', 'mason_timber'] },
  stonearch: { mid: 130, far: 420, end: 9000, sheets: ['mason_ashlar', 'mason_stone', 'mason_concrete', 'mason_snow'] },
  stonepier: { mid: 130, far: 420, end: 9000, sheets: ['mason_ashlar', 'mason_snow'] },
  railtunnel: { mid: 60, far: 260, end: 9000, sheets: ['mason_ashlar', 'mason_concrete', 'mason_snow', 'mason_ballast', 'mason_steel', 'mason_timber', 'mason_bits', 'rock'], bare: true },
  tunnel: { mid: 130, far: 420, end: 6000, sheets: ['mason_ashlar', 'mason_plaster', 'mason_concrete'] },
  barrel: { mid: 12, far: 40, end: 350, quiet: true },
  haystack: { mid: 235, far: 470, end: 1600, sheets: ['straw'] },
  hay: { mid: 10, far: 268, end: 900, sheets: ['straw'] },
  pumpjack: { mid: 45, far: 170, end: 2600, sheets: ['oiltowers'], topple: true },
  watertank: { mid: 50, far: 190, end: 2200, sheets: ['oiltowers'], topple: true },
  derrick: { mid: 60, far: 280, end: 6000, sheets: ['oiltowers'], topple: true },
  column: { mid: 55, far: 260, end: 6000, sheets: ['oiltowers'], topple: true },
  flare: { mid: 70, far: 320, end: 7000, sheets: ['oiltowers'], topple: true },
  barge: { mid: 45, far: 190, end: 2000, sheets: ['works'] },
  conveyor: { mid: 35, far: 150, end: 1600, sheets: ['works'] },
  shovel: { mid: 42, far: 170, end: 2200, sheets: ['works'] },
  pipe: { mid: 22, far: 100, end: 1500, sheets: ['oilfield'] },
  valves: { mid: 22, far: 75, end: 600, sheets: ['oilfield'] },
  piperack: { mid: 40, far: 160, end: 2600, sheets: ['oilfield'] },
  vessel: { mid: 45, far: 170, end: 1800, sheets: ['oilfield'] },
  fieldgun: { mid: 145, far: 423, end: 800 },
  container: { mid: 18, far: 70, end: 2200, sheets: ['harbour'] },
  quayside: { mid: 20, far: 110, end: 3000, sheets: ['harbour'] },
  tetrapod: { mid: 16, far: 70, end: 2000, sheets: ['harbour'] },
  bollard: { mid: 12, far: 40, end: 350, sheets: ['harbour'] },
  buoy: { mid: 22, far: 110, end: 1500, sheets: ['harbour'] },
  trawler: { mid: 38, far: 150, end: 2500, sheets: ['boats'] },
  lander: { mid: 32, far: 130, end: 1800, sheets: ['boats'] },
  hulk: { mid: 55, far: 190, end: 1400, sheets: 3, quiet: true },
  car: { mid: 50, far: 150, end: 900, sheets: ['car', 'car_c'] },
  rock: { mid: 158, far: 630, end: 1500, sheets: 2, detail: 'rock' },
  snowbank: { mid: 60, far: 240, end: 900, sheets: ['snowice'], bare: true },
  iceblock: { mid: 50, far: 200, end: 700, sheets: ['snowice'] },
  icesheet: { mid: 60, far: 400, end: 2500, sheets: ['snowice'], bare: true },
  lorry: { mid: 60, far: 180, end: 1100, sheets: ['lorry', 'lorry_c'] },
  tram: { mid: 90, far: 260, end: 1600 },
  logstack: { mid: 70, far: 300, end: 1800, sheets: ['timber'] },
  boards: { mid: 50, far: 220, end: 1200, sheets: ['sawn', 'timber'] },
  bones: { mid: 25, far: 90, end: 250, sheets: ['timber'] },
  tractor: { mid: 50, far: 150, end: 800, sheets: ['farm'] },
  cart: { mid: 50, far: 140, end: 700, sheets: ['farm'] },
  wagon: { mid: 70, far: 220, end: 1600, sheets: ['rail'] },
  loco: { mid: 80, far: 240, end: 1800, sheets: ['hill'] },
  orecart: { mid: 45, far: 120, end: 600, sheets: ['hill'] },
  sledge: { mid: 40, far: 110, end: 500, sheets: ['hill'] },
  trestle: { mid: 110, far: 320, end: 4000, sheets: ['hill'], topple: true },
  signal: { mid: 60, far: 160, end: 1200, sheets: ['rail'], topple: true },
  bufferstop: { mid: 40, far: 120, end: 600, sheets: ['rail'] },
  mast: { mid: 60, far: 160, end: 900, sheets: ['rail'], topple: true },
  crag: { mid: 110, far: 500, end: 2600, detail: 'rock' },
  ship: { mid: 120, far: 600, end: 9000 },
  quaycrane: { mid: 45, far: 200, end: 3000, sheets: ['railyard'], topple: true },
  steamer: { mid: 45, far: 190, end: 2000, sheets: ['railyard'] },
  sandbags: { mid: 45, far: 190, end: 700, sheets: ['army', 'army2'] },
  hedgehog: { mid: 45, far: 170, end: 700, topple: true, sheets: ['army', 'army2'] },
  teeth: { mid: 50, far: 220, end: 900, sheets: ['army', 'army2'] },
  tent: { mid: 55, far: 240, end: 1000, sheets: ['army', 'army2'] },
  ammo: { mid: 38, far: 120, end: 350, sheets: ['army', 'army2'] },
  fuel: { mid: 38, far: 120, end: 350, sheets: ['army', 'army2'] },
  kitchen: { mid: 45, far: 150, end: 450, sheets: ['army', 'army2'] },
  radio: { mid: 38, far: 120, end: 350, sheets: ['army', 'army2'] },
  mgnest: { mid: 45, far: 180, end: 700, sheets: ['army', 'army2'] },
  wire: { mid: 40, far: 110, end: 220, sheets: ['army', 'army2'] },
  trench: { mid: 45, far: 180, end: 700, sheets: ['army', 'army2'] },
  camonet: { mid: 60, far: 240, end: 900, sheets: ['army', 'army2'] },
  clods: { mid: 35, far: 110, end: 260, sheets: ['army', 'army2'] },
  fieldsign: { mid: 60, far: 150, end: 350, topple: true, sheets: ['army', 'army2'] },
  woodpile: { mid: 40, far: 160, end: 700, sheets: ['timber'] },
  stump: { mid: 42, far: 180, end: 450, sheets: ['deadwood'] },
  log: { mid: 45, far: 300, end: 700, sheets: ['deadwood'] },
  planewreck: { mid: 725, far: 1450, end: 2200 },
  stall: { mid: 25, far: 90, end: 600, sheets: ['market'] },
  crate: { mid: 20, far: 70, end: 500, sheets: ['market'] },
  cabin: { mid: 22, far: 80, end: 900, sheets: ['beach'] },
  parasol: { mid: 22, far: 75, end: 500, sheets: ['beach'] },
  boat: { mid: 25, far: 90, end: 600, sheets: ['beach'] },
  spoil: { mid: 55, far: 160, end: 1800, quiet: true },
  implement: { mid: 45, far: 120, end: 450, sheets: ['farm'] },
  pole: { mid: 30, far: 110, end: 1300, sheets: ['lines'], topple: true },
  pylon: { mid: 90, far: 380, end: 4500, sheets: ['lines'], topple: true },
  snowpole: { mid: 20, far: 60, end: 420, sheets: ['lines'], topple: true },
  jars: { mid: 14, far: 45, end: 300, sheets: ['souk'] },
  wares: { mid: 14, far: 45, end: 300, sheets: ['souk'] },
  rug: { mid: 20, far: 60, end: 400, sheets: ['souk'] },
  blacktent: { mid: 35, far: 140, end: 1400, sheets: ['souk'] },
  palmfence: { mid: 18, far: 55, end: 400, sheets: ['souk'] },
  bench: { mid: 14, far: 45, end: 300, sheets: ['street'] },
  lamp: { mid: 26, far: 90, end: 800, sheets: ['street'], topple: true, quiet: true },
  sign: { mid: 18, far: 60, end: 400, sheets: ['street'], topple: true, quiet: true },
  bicycle: { mid: 16, far: 90, end: 220, sheets: ['street'], quiet: true },
  dustbin: { mid: 12, far: 40, end: 260, sheets: ['street'], quiet: true },
  well: { mid: 22, far: 80, end: 600, sheets: ['street'] },
  trough: { mid: 16, far: 60, end: 400, sheets: ['street'] },
  handpump: { mid: 14, far: 45, end: 300, sheets: ['street'], quiet: true },
  churns: { mid: 12, far: 40, end: 240, sheets: ['street'], quiet: true },
  grave: { mid: 16, far: 55, end: 350, sheets: ['stones'], topple: true },
  shrine: { mid: 22, far: 75, end: 700, sheets: ['stones'], topple: true },
  statue: { mid: 45, far: 160, end: 1200, sheets: ['stones'] },
  adpillar: { mid: 28, far: 100, end: 700, sheets: ['stones'], quiet: true },
  laundry: { mid: 18, far: 60, end: 450, sheets: ['yard'], quiet: true },
  ladder: { mid: 16, far: 50, end: 350, sheets: ['yard'] },
  doghouse: { mid: 14, far: 45, end: 300, sheets: ['yard'] },
  cafe: { mid: 16, far: 50, end: 300, sheets: ['yard'], quiet: true },
  flowerbox: { mid: 14, far: 45, end: 250, sheets: ['yard'] },
  newsstand: { mid: 18, far: 60, end: 400, sheets: ['yard'] } };

export interface Look { solid: THREE.BufferGeometry[]; panes: (THREE.BufferGeometry | null)[]; }
export interface BakedKind { whole: Look[]; left: (Look | null)[]; }
const LAYERS = 126, NAMES = ['a', 'b', 'c'], GLASS = 'glass';
function sheetsOf(kind: PropKind) {
  const s = BAKED[kind]!.sheets ?? 1;
  return new Map(typeof s === 'number' ? NAMES.slice(0, s).map((n, i) => [n, i ? `${kind}_${n}` : kind]) : s.map((n) => [n, n]));
}

const _v = new THREE.Vector3();
function numbers(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array | Float64Array {
  const inner = a instanceof THREE.InterleavedBufferAttribute ? a.data : null, from = a.array as Float32Array, n = a.itemSize, step = inner?.stride ?? n, first = inner ? (a as THREE.InterleavedBufferAttribute).offset : 0, full = a.normalized ? THREE.MathUtils.normalize(1, from) : 1;
  if (step === n && full === 1) return from;
  const out = new Float64Array(a.count * n);
  for (let i = 0, o = 0; i < a.count; i++) for (let k = 0; k < n; k++, o++) out[o] = from[first + i * step + k];
  if (full !== 1) for (let o = 0; o < out.length; o++) out[o] = Math.max(out[o] / full, -1);
  return out;
}
function shape(part: Part, surfaces: readonly Surface[]) {
  const turn = new THREE.Matrix3().getNormalMatrix(part.matrix), count = surfaces.reduce((n, s) => n + s.geometry.getAttribute('position').count, 0);
  const pos = new Float32Array(count * 3), nrm = new Int8Array(count * 4), idx = new Uint32Array(surfaces.reduce((n, s) => n + s.geometry.index!.count, 0)), out = new THREE.BufferGeometry();
  let at = 0, end = 0;
  for (const { geometry: g } of surfaces) {
    const p = numbers(g.getAttribute('position')), n = numbers(g.getAttribute('normal')), { array: ix, count: corners } = g.index!, wide = g.getAttribute('normal').itemSize, points = p.length / 3;
    for (let i = 0; i < corners; i++) idx[end++] = ix[i] + at;
    for (let i = 0; i < points; i++, at++) {
      _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(part.matrix);
      pos[at * 3] = _v.x; pos[at * 3 + 1] = _v.y; pos[at * 3 + 2] = _v.z;
      _v.set(n[i * wide], n[i * wide + 1], n[i * wide + 2]).applyMatrix3(turn).normalize().multiplyScalar(127).round();
      nrm[at * 4] = _v.x; nrm[at * 4 + 1] = _v.y; nrm[at * 4 + 2] = _v.z;
    }
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
function solid(where: string, part: Part, surfaces: readonly Surface[], layer: (material: string) => number, detail: number) {
  const out = shape(part, surfaces), turn = new THREE.Matrix3().getNormalMatrix(part.matrix), count = out.getAttribute('position').count;
  const tan = new Int8Array(count * 4), uv = new Float32Array(count * 2), tone = new Uint8Array(count * 4).fill(255);
  let at = 0;
  for (const { geometry: g, material } of surfaces) {
    const sheet = layer(material.name), [t, u, c] = ['tangent', 'uv', 'color'].map((k) => (g.hasAttribute(k) ? numbers(g.getAttribute(k)) : null)), own = c && g.getAttribute('color').itemSize;
    if (!t || !u) throw new Error(`${where} has no ${u ? 'tangents' : 'UVs'}, export it with dpkit.prop`);
    for (let i = 0; i < t.length / 4; i++, at++) {
      _v.set(t[i * 4], t[i * 4 + 1], t[i * 4 + 2]).applyMatrix3(turn).normalize().multiplyScalar(127).round();
      tan[at * 4] = _v.x; tan[at * 4 + 1] = _v.y; tan[at * 4 + 2] = _v.z;
      tan[at * 4 + 3] = (sheet + 1) * (t[i * 4 + 3] < 0 ? -1 : 1);
      uv[at * 2] = u[i * 2];
      uv[at * 2 + 1] = u[i * 2 + 1];
      for (let k = 0; c && own && k < 3; k++) tone[at * 4 + k] = Math.round(Math.sqrt(Math.min(1, Math.max(0, c[i * own + k]))) * 255);
      tone[at * 4 + 3] = detail;
    }
  }
  out.setAttribute('aTan', new THREE.BufferAttribute(tan, 4, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aTone', new THREE.BufferAttribute(tone, 4, true));
  return out;
}
async function look(url: string, part: Part, layer: (material: string) => number, detail: number, rest: () => Promise<void>): Promise<Look> {
  const sort = part.lods.map((l) => [l.filter((s) => s.material.name !== GLASS), l.filter((s) => s.material.name === GLASS)] as const);
  const made: Look = { solid: [], panes: [] };
  for (const [i, [l]] of sort.entries()) { await rest(); made.solid.push(solid(`${url}: ${part.name}_lod${i}`, part, l, layer, detail)); }
  for (const [, l] of sort) made.panes.push(l.length ? shape(part, l) : null);
  return made;
}
export class BakedSet {
  readonly key: string;
  readonly kinds = new Map<PropKind, BakedKind>();
  color!: THREE.CompressedArrayTexture;
  normal!: THREE.CompressedArrayTexture;
  megabytes = 0;
  users = 0;
  due = 0;
  private waiting: Fill[] = [];
  private readonly names: string[] = [];
  private readonly wanted: ReadonlyMap<PropKind, ReadonlySet<number>>;
  private filling: Promise<void> | null = null;
  constructor(key: string, wanted: ReadonlyMap<PropKind, ReadonlySet<number>>) { this.key = key; this.wanted = wanted; }
  /** The shapes, until the battle that asked for them has copied them into its batches. */
  async shapes(): Promise<this> {
    if (!this.kinds.size) await (this.filling ??= this.fill().finally(() => { this.filling = null; }));
    return this;
  }
  private async fill(): Promise<void> {
    const files = new AssetPack(), { names } = this;
    const found = await Promise.all([...this.wanted].map(async ([kind, used]) => {
      const url = `props/${kind}.glb`, { parts } = await files.model(url), pick = (name: string) => { const p = parts.get(name); if (p?.lods.length !== 3) throw new Error(`${url}: ${name} needs _lod0, _lod1 and _lod2`); return p; };
      return { kind, url, looks: [...used].map((v) => ({ v, whole: pick(`v${v}`), left: parts.has(`v${v}x`) ? pick(`v${v}x`) : null })) };
    }));
    const rest = rests(12);
    for (const { kind, url, looks } of found) {
      const row = BAKED[kind]!, sheets = sheetsOf(kind), detail = row.bare ? BARE : row.detail ? surfaceLayer(row.detail) + 1 : 0, made: BakedKind = { whole: [], left: [] };
      const layer = (material: string): number => {
        const name = sheets.size > 1 ? sheets.get(material) : [...sheets.values()][0];
        if (!name) throw new Error(`${url} uses material "${material}", the row in baked.ts allows ${[...sheets.keys()].join(', ')}`);
        return names.includes(name) ? names.indexOf(name) : names.push(name) - 1;
      };
      for (const { v, whole, left } of looks) { made.whole[v] = await look(url, whole, layer, detail, rest); made.left[v] = left && await look(url, left, layer, detail, rest); }
      this.kinds.set(kind, made);
    }
    files.dispose();
  }
  async load(size: number): Promise<this> {
    await this.shapes();
    const { names } = this;
    if (names.length > LAYERS) throw new Error(`${names.length} sheets of props on one map, room for ${LAYERS}`);
    this.color = squeezed(size, Math.max(1, names.length), true);
    this.normal = squeezed(size, Math.max(1, names.length), false);
    this.megabytes = (names.length * size * size * 2 * 4) / 3 / 2 ** 20;
    this.waiting = await Promise.all(names.flatMap((name, layer) => [
      picture(`props/${name}.webp`, size).then((p) => ({ picture: p, to: this.color, layer })),
      picture(`props/${name}_n.webp`, size).then((p) => ({ picture: p, to: this.normal, layer })),
    ]));
    return this;
  }
  uploads(r: THREE.WebGLRenderer): Pieces<void> { return squeezing(r, this.waiting); }
  dispose() {
    this.color.dispose();
    this.normal.dispose();
    for (const w of this.waiting) w.picture.close();
    this.waiting = [];
    this.kinds.clear();
  }
}

let current: BakedSet | null = null, coming: { key: string; set: Promise<BakedSet> } | null = null;
const spare = (s: BakedSet | null): void => { if (s && s !== current && s.users === 0) s.dispose(); };
export function aheadBaked(map: GameMap, q: Quality): Promise<BakedSet> {
  const size = q.phone ? 256 : q.tier === 'low' || q.tier === 'medium' ? 512 : 1024, kinds = new Map<PropKind, Set<number>>();
  for (const p of map.props) {
    const row = p.part || p.floe ? undefined : BAKED[p.kind];
    if (!row) continue;
    if (!kinds.has(p.kind)) kinds.set(p.kind, new Set());
    kinds.get(p.kind)!.add(choose(p).v);
  }
  const key = `${size}|${[...kinds].map(([k, v]) => `${k}:${[...v].sort((a, b) => a - b).join('.')}`).sort().join()}`;
  if (coming?.key === key) return coming.set;
  const made = { key, set: new BakedSet(key, kinds).load(size) };
  coming = made;
  made.set.then((s) => {
    if (coming !== made) { s.dispose(); return; }
    const old = current;
    current = s;
    spare(old);
  }, () => { if (coming === made) coming = null; });
  return made.set;
}
export async function loadBaked(map: GameMap, q: Quality): Promise<BakedSet> {
  const s = await aheadBaked(map, q);
  s.due++;
  return s.shapes();
}
export function forgetBaked(): void { const old = current; current = coming = null; spare(old); }
export function takeBaked(): BakedSet {
  if (!current) throw new Error('PropsView.load must finish before the view is built');
  current.users++;
  return current;
}
/** Every load is followed by one view; while another one is still to come the shapes have to stay. */
export function spendBaked(s: BakedSet): void { if ((s.due = Math.max(0, s.due - 1)) === 0) s.kinds.clear(); }
export function leaveBaked(s: BakedSet): void { s.users--; spare(s); }
