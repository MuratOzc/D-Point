import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { GameMap } from '../../../world/map.ts';
import { PLANTS, type PlantKind } from '../../../world/props/plants.ts';
import { AssetPack, type Model, type Surface } from '../../gpu/assets.ts';
import { rests } from '../../gpu/pieces.ts';
import type { Quality } from '../../gpu/quality.ts';
import { CARD, THIN } from './foliageMaterial.ts';
import { loadHerbs } from './undergrowth.ts';

export const LEVELS = 3;
export interface Shape { key: string; kind: PlantKind; lods: THREE.BufferGeometry[]; stump: THREE.BufferGeometry | null; cut: number; mid: number; radius: number; }
export interface PlantUniforms { tFol: { value: THREE.Texture | null }; tFolN: { value: THREE.Texture | null }; uLeaves: { value: number }; uNeedles: { value: number }; uTwigs: { value: number }; }
export interface PlantSet { shapes: Map<PlantKind, Shape[]>; uniforms: PlantUniforms; herbs: { color: THREE.Texture; normal: THREE.Texture }; }

const solid = (sheet: string) => sheet.startsWith('bark_') || sheet === 'wood' || sheet === 'agave';
export const NEEDLES: ReadonlySet<string> = new Set<PlantKind>(['pine', 'spruce', 'stonepine', 'cypress']);
const VARIANTS = 'abcdef', TWIGS = 'bare';

export const STEPS = [{ keep: 1, wood: 0 }, { keep: 0.66, wood: 1 }, { keep: 0.42, wood: 1 }, { keep: 0.26, wood: 1 }, { keep: 0.155, wood: 2 }] as const;

interface Card { verts: number[]; index: number[]; at: THREE.Vector3; tip: THREE.Vector3; }
function cards({ geometry: g }: Surface): Card[] | null {
  const p = g.getAttribute('position'), u = g.getAttribute('uv'), ix = g.index!, up = new Uint32Array(p.count).map((_, i) => i);
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < ix.count; t += 3) { const a = root(ix.getX(t)); up[root(ix.getX(t + 1))] = a; up[root(ix.getX(t + 2))] = a; }
  const by = new Map<number, Card>(), list: Card[] = [];
  for (let i = 0; i < p.count; i++) { const r = root(i); let c = by.get(r); if (!c) { by.set(r, (c = { verts: [], index: [], at: new THREE.Vector3(), tip: new THREE.Vector3() })); list.push(c); } c.verts.push(i); }
  for (let t = 0; t < ix.count; t++) by.get(root(ix.getX(t)))!.index.push(ix.getX(t));
  if (list.length < 16 || list.some((c) => c.verts.length > 10 || c.verts.length & 1)) return null;
  for (const c of list) {
    const v = c.verts.map((i) => u.getY(i)), ends = [[c.at, Math.max(...v)], [c.tip, Math.min(...v)]] as const;
    for (const [to, edge] of ends) {
      const row = c.verts.filter((i) => Math.abs(u.getY(i) - edge) < 0.01);
      for (const i of row) to.addScaledVector(_v.fromBufferAttribute(p, i), 1 / row.length);
    }
  }
  const near = new Float64Array(list.length).fill(1e9), out: Card[] = [];
  let next = list.reduce((best, c, i) => (c.at.y > list[best]!.at.y ? i : best), 0);
  while (out.length < list.length) {
    const c = list[next]!;
    out.push(c);
    near[next] = -1;
    let far = -1;
    for (let i = 0; i < list.length; i++) {
      if (near[i] < 0) continue;
      const d = list[i].at.distanceToSquared(c.at);
      if (d < near[i]) near[i] = d;
      if (far < 0 || near[i] > near[far]) far = i;
    }
    // The second card of a crossed pair stands on the same spot and must come and go with the first.
    for (let i = 0; i < list.length; i++) if (near[i] >= 0 && near[i] < 1e-4) { out.push(list[i]); near[i] = -1; if (far === i) far = -1; }
    if (far < 0) for (let i = 0; i < list.length; i++) if (near[i] >= 0 && (far < 0 || near[i] > near[far])) far = i;
    next = far;
  }
  return out;
}
const _v = new THREE.Vector3();

class Merge {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly dat: number[] = [];
  private readonly card: number[] = [];
  private readonly layer: Map<string, number>;
  constructor(layer: Map<string, number>) { this.layer = layer; }
  private vertex({ geometry: g, material }: Surface, i: number, to: THREE.Vector3 | null, rank: number) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv'), c = g.getAttribute('color'), x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 32767 / CARD;
    this.pos.push(x, y, z);
    this.nor.push(Math.round(n.getX(i) * 127), Math.round(n.getY(i) * 127), Math.round(n.getZ(i) * 127), 0);
    this.uv.push(u.getX(i), u.getY(i));
    this.dat.push(this.layer.get(material.name)!, Math.round(c.getX(i) * 255), Math.round(c.getY(i) * 255), Math.round(c.getZ(i) * 255));
    this.card.push(to ? Math.round((to.x - x) * s) : 0, to ? Math.round((to.y - y) * s) : 0, to ? Math.round((to.z - z) * s) : 0, Math.round(rank * 32767));
    return this.pos.length / 3 - 1;
  }
  solid(list: Surface[]) {
    const out: number[] = [];
    for (const s of list) {
      const first = this.pos.length / 3, ix = s.geometry.index!, n = s.geometry.getAttribute('position').count;
      for (let i = 0; i < n; i++) this.vertex(s, i, null, -1);
      for (let t = 0; t < ix.count; t++) out.push(first + ix.getX(t));
    }
    return out;
  }
  leaves(s: Surface, list: Card[]): { index: number[]; ends: number[] } {
    const p = s.geometry.getAttribute('position'), u = s.geometry.getAttribute('uv'), index: number[] = [], ends: number[] = [], to = new THREE.Vector3(), curtain = CURTAIN.has(s.material.name);
    list.forEach((c, k) => {
      const at = new Map<number, number>();
      for (const i of c.verts) {
        const row = c.verts.filter((j) => Math.abs(u.getY(j) - u.getY(i)) < 0.01);
        to.set(0, 0, 0);
        for (const j of row) to.add(_v.fromBufferAttribute(p, j));
        to.divideScalar(row.length);
        if (!curtain) to.copy(c.at).lerp(c.tip, HEART);
        at.set(i, this.vertex(s, i, to, curtain ? -0.1 - (0.8 * k) / list.length : k / list.length));
      }
      for (const i of c.index) index.push(at.get(i)!);
      ends.push(index.length);
    });
    return { index, ends };
  }
  build(lists: number[][]): THREE.BufferGeometry[] {
    const n = this.pos.length / 3, attrs = { position: new THREE.Float32BufferAttribute(this.pos, 3), normal: new THREE.BufferAttribute(new Int8Array(this.nor), 4, true), uv: new THREE.Float32BufferAttribute(this.uv, 2), aDat: new THREE.BufferAttribute(new Uint8Array(this.dat), 4, true), aCard: new THREE.BufferAttribute(new Int16Array(this.card), 4, true) };
    return lists.map((l) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
      return g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(l) : new Uint16Array(l), 1));
    });
  }
}
const HEART = 0.75;
const CURTAIN: ReadonlySet<string> = new Set(['willow']);
export function levels(lods: Surface[][], layer: Map<string, number>): THREE.BufferGeometry[] {
  const leaf = lods[0].filter((s) => !solid(s.material.name)), list = leaf.length === 1 ? cards(leaf[0]) : null;
  if (!list) {
    const m = new Merge(layer), whole = m.build([m.solid(lods[0])])[0];
    return STEPS.map(() => whole);
  }
  const m = new Merge(layer), { index, ends } = m.leaves(leaf[0], list), wood = lods.map((l) => m.solid(l.filter((s) => solid(s.material.name))));
  return m.build(STEPS.map((s) => [...index.slice(0, ends[Math.min(list.length, Math.ceil(list.length * s.keep * (1 + THIN))) - 1]), ...wood[s.wood]]));
}
async function shapesOf(kind: PlantKind, model: Model, layer: Map<string, number>, rest: () => Promise<void>): Promise<Shape[]> {
  const out: Shape[] = [];
  for (const v of VARIANTS) {
    const part = model.parts.get(v), foot = model.parts.get(`${v}_stump`);
    if (!part) break;
    await rest();
    const lods = levels(part.lods, layer), p = lods[0].getAttribute('position'), mid = (part.box.min.y + part.box.max.y) / 2;
    let radius = 0;
    for (let i = 0; i < p.count; i++) radius = Math.max(radius, Math.hypot(p.getX(i), p.getY(i) - mid, p.getZ(i)));
    const cut = foot?.matrix.elements[13] ?? 0, m = new Merge(layer), stump = foot ? m.build([m.solid(foot.lods[0])])[0].translate(0, cut, 0) : null;
    out.push({ key: kind + v, kind, lods, stump, cut, mid, radius });
  }
  return out;
}
export const kindsOn = (map: Pick<GameMap, 'props' | 'sceneryKinds'>): PlantKind[] =>
  [...new Set([...map.props.filter((p) => !p.part).map((p) => p.kind), ...map.sceneryKinds])].filter((k): k is PlantKind => TREE_KINDS.has(k)).sort();

let current: { key: string; pack: AssetPack; set: Promise<PlantSet>; done: PlantSet | null } | null = null;
async function read(kinds: PlantKind[], size: number, pack: AssetPack): Promise<PlantSet> {
  const models = await Promise.all(kinds.map((k) => pack.model(`foliage/${k}.glb`)));
  const sheets = new Set(models.flatMap((m) => [...m.materials.keys()]));
  sheets.delete('wood');
  const needles = [...sheets].filter((s) => NEEDLES.has(s)), leaves = [...needles, ...[...sheets].filter((s) => !solid(s) && !NEEDLES.has(s) && s !== TWIGS), ...[TWIGS].filter((s) => sheets.has(s))], list = [...leaves, 'wood', ...[...sheets].filter(solid)], layer = new Map(list.map((s, i) => [s, i]));
  const [color, normal, herbs] = await Promise.all([
    pack.array(list.map((s) => `foliage/${s}.webp`), { size, srgb: true, flipY: false }),
    pack.array(list.map((s) => `foliage/${s}_n.webp`), { size, flipY: false }),
    loadHerbs(pack, Math.min(2048, size * 2)),
  ]);
  const rest = rests(12), shapes = new Map<PlantKind, Shape[]>();
  for (const [i, k] of kinds.entries()) shapes.set(k, await shapesOf(k, models[i], layer, rest));
  return { shapes, uniforms: { tFol: { value: color }, tFolN: { value: normal }, uLeaves: { value: leaves.length }, uNeedles: { value: needles.length }, uTwigs: { value: sheets.has(TWIGS) ? leaves.length - 1 : leaves.length } }, herbs };
}
/** Loads the plants a map uses; must have finished before its `PropsView` is built. */
export function loadPlants(map: Pick<GameMap, 'props' | 'sceneryKinds'>, q: Quality): Promise<PlantSet> {
  const kinds = kindsOn(map), size = q.phone ? 256 : q.tier === 'low' ? 512 : 1024, key = `${kinds.join()}|${size}`;
  if (current?.key === key) return current.set;
  const old = current, pack = new AssetPack(), next: NonNullable<typeof current> = { key, pack, set: read(kinds, size, pack), done: null };
  current = next;
  old?.pack.dispose();
  void next.set.then((s) => { next.done = s; }, () => { if (current === next) current = null; });
  return next.set;
}
export function forgetPlants(): void { current?.pack.dispose(); current = null; }
export function loadedPlants(): PlantSet {
  if (!current?.done) throw new Error('plants are not loaded: await loadPlants(map, quality) first');
  return current.done;
}
const mod = (a: number, n: number): number => ((a % n) + n) % n;
export function shapeFor(set: PlantSet, kind: PlantKind, variant: number, half: V3): { shape: Shape; scale: V3 } {
  const list = set.shapes.get(kind)!, info = PLANTS[kind], shape = list[mod(Math.floor(variant), list.length)], k = half[1] / info.half[1];
  return { shape, scale: info.shape === 'tree' ? [k, k, k] : [half[0] / info.half[0], k, half[2] / info.half[2]] };
}
export const TREE_KINDS: ReadonlySet<string> = new Set(Object.keys(PLANTS).filter((k) => k !== 'stump' && k !== 'log'));
