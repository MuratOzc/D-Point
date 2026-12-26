import * as THREE from 'three';
import { DEG, clamp } from '../../../core/math.ts';
import type { MapProp, PropKind } from '../../../world/types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import type { GameMap } from '../../../world/map.ts';
import { TRACK_M, heftOf, tripS } from '../../../world/props/heft.ts';
import { aboutFace, choose, fitRows, standMatrix } from '../../../world/props/models.ts';
import { PRESSED, RUBBLE } from '../../../world/props/remains.ts';
import { topOf } from '../../../world/props/shape.ts';
import { Crowd } from '../../gpu/crowd.ts';
import type { Quality } from '../../gpu/quality.ts';
import { lookOf } from '../maps/index.ts';
import { covers } from '../sky/cover.ts';
import { uploadPropAssets } from './assets.ts';
import { BAKED, leaveBaked, takeBaked, type BakedSet, type Look } from './baked.ts';
import { WIRE_POINTS } from './clutter.ts';
import { hash01 } from '../plants/forest.ts';
import { Press, hullOf, makePressDepthMaterial, strips, type Hull, type Strips } from './press.ts';
import { PROP_ART, type Maker, type Site } from './registry.ts';
import { keep, makeBakedMaterial, makePaneMaterial, makeStructMaterial } from './structMaterial.ts';
import { TREE_KINDS } from '../plants/treeGeom.ts';
import { TRAM_WIRE } from './urban.ts';
import { Wires } from './wires.ts';
import { PYLON_POINTS } from './yard.ts';

interface Model { batch: Batch; steps: number[]; at: number[]; high: number; panes?: (number | undefined)[]; cast: readonly [near: number, until: number, far: number]; }
type Pair = [number, number];
interface Item {
  p: MapProp;
  pose: MapProp; fit: THREE.Matrix4 | null;
  model: Model; wreck: Model | null; size: V3; wreckSize: V3; r: number; down: boolean; gone: boolean;
  id: Pair; slot: 0 | 1; step: number; next: number; fade: number;
  pane: Pair | null;
  n: number; on: boolean; dim: boolean;
}
interface Anim { it: Item; t: number; time: number; mode: 'sink' | 'topple' | 'press' | 'fall'; ax: THREE.Vector3; end: number; rate: number; angle: number; extra: number; }

interface Slide { t: number; time: number; from: MapProp; to: MapProp; hop: number; }

const FADE_S = 0.8, SHADES = 32, HOLD = 0.04;
const JUMP_M = 30, JUMP_ZOOM = 1.1;
const REACH = { low: [1.2, 0.8, 0.6], medium: [2.2, 1.2, 0.8], high: [4, 1.8, 1], ultra: [5.5, 2.4, 1.4] } as const;
const SHAKE_S = 0.35;
const RAISED_M = 0.35, FALLEN: V3 = [0, -0.3, 0], near: MapProp[] = [];
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _v = new THREE.Vector3(), _q2 = new THREE.Quaternion();

const turned = (from: number, to: number) => { const d = (to - from) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
function only(g: THREE.BufferGeometry, index: readonly number[]) {
  const out = new THREE.BufferGeometry(), place = new Map<number, number>();
  for (const i of index) if (!place.has(i)) place.set(i, place.size);
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize, from = a.array, to = new (from.constructor as new (length: number) => typeof from)(place.size * n);
    for (const [i, k] of place) for (let c = 0; c < n; c++) to[k * n + c] = from[i * n + c];
    out.setAttribute(name, new THREE.BufferAttribute(to, n, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(Uint32Array.from(index, (i) => place.get(i)!), 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
function split(g: THREE.BufferGeometry, high: number): [below: THREE.BufferGeometry, rest: THREE.BufferGeometry] {
  const pos = g.getAttribute('position'), ix = g.index!, up = Int32Array.from({ length: pos.count }, (_, i) => i), same = new Map<string, number>(), top = new Float32Array(pos.count).fill(-Infinity);
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`, o = same.get(k); if (o === undefined) same.set(k, i); else up[root(i)] = root(o); }
  for (let i = 0; i < ix.count; i += 3) { up[root(ix.getX(i))] = root(ix.getX(i + 1)); up[root(ix.getX(i + 1))] = root(ix.getX(i + 2)); }
  for (let i = 0; i < pos.count; i++) { const r = root(i); top[r] = Math.max(top[r], pos.getY(i)); }
  const lists: [number[], number[]] = [[], []];
  for (let i = 0; i < ix.count; i += 3) lists[top[root(ix.getX(i))]! < high + 0.02 ? 0 : 1].push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  return lists.map((l) => only(g, l)) as [THREE.BufferGeometry, THREE.BufferGeometry];
}
function floored(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), ix = g.index!, { min, max } = g.boundingBox!, roof: number[] = [];
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] as const; if (t.every((k) => pos.getY(k) > max.y - 0.15 && nor.getY(k) > 0.5)) roof.push(t[0], t[2], t[1]); }
  const low = only(g, roof), p = low.getAttribute('position'), n = low.getAttribute('normal'), tan = low.getAttribute('aTan').array as Int8Array, count = pos.count, out = new THREE.BufferGeometry();
  for (let i = 0; i < p.count; i++) { p.setY(i, min.y + max.y - p.getY(i) + 0.08); n.setY(i, -n.getY(i)); tan[i * 4 + 3] = -tan[i * 4 + 3]; }
  for (const [name, a] of Object.entries(g.attributes)) {
    const from = a.array, more = low.getAttribute(name).array, to = new (from.constructor as new (length: number) => typeof from)(from.length + more.length);
    to.set(from); to.set(more, from.length);
    out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(Uint32Array.from([...ix.array, ...[...low.index!.array].map((k) => k + count)]), 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
class Batch {
  readonly mesh: Crowd;
  readonly flat: Strips;
  private readonly tint = new THREE.Color();
  private readonly casts: Int32Array;
  private readonly over: Int32Array;
  private readonly covers: Uint8Array;
  constructor(material: (flat: Strips) => THREE.Material, shadows: boolean, geometries: readonly THREE.BufferGeometry[], instances: number) {
    let verts = 3, index = 3;
    for (const g of geometries) { verts += g.getAttribute('position').count; index += g.index!.count; }
    this.flat = strips(Math.max(1, instances));
    const most = Math.max(1, instances);
    this.mesh = new Crowd(most, verts, index, material(this.flat));
    this.mesh.casts = this.casts = new Int32Array(most).fill(-1);
    this.over = new Int32Array(most).fill(-1);
    this.covers = new Uint8Array(most);
    this.mesh.customDepthMaterial = makePressDepthMaterial(this.flat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = shadows;
    this.mesh.visible = geometries.length > 0;
    for (const g of geometries) this.mesh.addGeometry(g);
  }
  add(step: number, r = 1, g = 1, b = 1) {
    const id = this.mesh.addInstance(step);
    this.mesh.setColorAt(id, this.tint.setRGB(r, g, b));
    this.casts[id] = this.over[id] = -1;
    this.covers[id] = 0;
    return id;
  }
  set roofs(on: boolean) { this.mesh.casts = on ? this.over : this.casts; }
  cast(id: number, step: number, visible: boolean) { this.casts[id] = visible ? step : -1; if (this.covers[id]) this.over[id] = this.casts[id]; }
  cover(id: number, on: boolean) { this.covers[id] = Number(on); this.over[id] = on ? this.casts[id] : -1; }
  remove(id: number) { this.mesh.deleteInstance(id); this.cast(id, 0, false); }
  press(id: number, strip: readonly number[]) {
    (this.flat.value.image.data as Float32Array).set(strip, id * 4);
    this.flat.value.needsUpdate = true;
  }
  dispose() {
    this.mesh.dispose();
    this.flat.value.dispose();
    this.mesh.customDepthMaterial!.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
  draw(id: number, step: number | undefined, a: number) {
    this.mesh.setVisibleAt(id, step !== undefined && a > 0);
    if (step === undefined || a <= 0) return;
    this.mesh.setGeometryIdAt(id, step);
    this.mesh.setAlphaAt(id, a);
  }
}

export class Structures {
  readonly group = new THREE.Group();
  readonly stats = { structures: 0, verts: 0, propsMB: 0 };
  private readonly map: GameMap;
  private readonly baked: BakedSet = takeBaked();
  private readonly batches: Batch[];
  private readonly burst: (p: MapProp, dir: V3) => void;
  private readonly wires: Map<PropKind, Wires>;
  private readonly items: Item[] = [];
  private readonly byProp = new Map<number, Item>();
  private readonly tall: Item[] = [];
  private readonly anims: Anim[] = [];
  private readonly lying = new Set<Item>();
  private readonly rest = new Map<number, THREE.Quaternion>();
  private readonly slides = new Map<Item, Slide>();
  private readonly shakes = new Map<Item, { t: number; power: number; ax: THREE.Vector3 }>();
  private readonly eye = new THREE.Vector3();
  private zoom = 1;
  private flown = 0;
  private readonly due: Float64Array;
  private readonly fading = new Set<Item>();
  private readonly press: Press;
  private readonly hulls = new Map<Model, Hull>();

  constructor(map: GameMap, q: Quality, burst: (p: MapProp, dir: V3) => void) {
    this.map = map;
    this.burst = burst;
    this.press = new Press(map);
    const props = map.props.filter((p) => !p.part && !p.floe && !TREE_KINDS.has(p.kind)), [near, fine, reach] = REACH[q.tier];
    const kits: THREE.BufferGeometry[] = [], cast: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], made = {} as Batch, poured = {} as Batch, models = new Map<string, Model>();
    const far = (at: number[], p: MapProp) => at.map((d) => (p.half[1] > 1.5 ? Math.min(d, 2500) : d));
    const fits = fitRows(map.props), tints = lookOf(map.id).tint ?? {};
    const plans: { p: MapProp; pose: MapProp; fit: THREE.Matrix4 | null; model: Model; wreck: Model | null; size: V3; wreckSize: V3; still?: true }[] = [], apart = new Map<string, ReturnType<typeof split>[]>();
    const once = (key: string, make: () => Model) => { let m = models.get(key); if (!m) models.set(key, (m = make())); return m; };
    for (const p of props) {
      const row = BAKED[p.kind], art = PROP_ART[p.kind];
      if (row) {
        const kind = this.baked.kinds.get(p.kind)!, { v, half, about } = choose(p), end = row.end * reach, far1 = Math.min(row.far * fine, end * 0.8), at = [Math.min(row.mid * fine, far1 * 0.8), far1, end], fit = fits.get(p.id) ?? null, size: V3 = [p.half[0] / half[0], p.half[1] / half[1], p.half[2] / half[2]];
        const steps = ({ solid, panes }: Look): Omit<Model, 'batch' | 'at'> => { const ids = solid.map((g) => cast.push(g) - 1); return { steps: ids, cast: [ids[1], at[0], ids[2]], high: solid[0].boundingBox!.max.y, ...(panes.some((g) => g) ? { panes: panes.map((g) => (g ? glass.push(g) - 1 : undefined)) } : {}) }; }, left = kind.left[v];
        const rail = TRACK_M[p.kind], parted = (part: 0 | 1): Look => ({ solid: apart.get(`${p.kind}:${v}`)!.map((g) => g[part]), panes: part ? kind.whole[v].panes : [] });
        if (rail && !apart.has(`${p.kind}:${v}`)) apart.set(`${p.kind}:${v}`, kind.whole[v]!.solid.map((g) => split(g, rail)));
        const model = once(`${p.kind}:${v}`, () => ({ batch: poured, ...steps(rail ? parted(1) : p.kind === 'container' ? { ...kind.whole[v]!, solid: kind.whole[v]!.solid.map(floored) } : kind.whole[v]!), at }));
        if (about) fit?.multiply(_r.makeRotationY(Math.PI));
        const pose = about ? aboutFace(p) : p;
        if (rail) { const stood = map.origin(p); plans.push({ p: stood, pose: about ? aboutFace(stood) : stood, fit: null, model: once(`${p.kind}:${v}:rail`, () => ({ batch: poured, ...steps(parted(0)), at })), wreck: null, size, wreckSize: size, still: true }); }
        plans.push({ p, pose, fit, model, wreck: left ? once(`${p.kind}:${v}:x`, () => ({ batch: poured, ...steps(left), at: far(at, p) })) : null, size, wreckSize: row.topple ? [size[1], size[0], size[2]] : size });
        continue;
      }
      if (!art) continue;
      const seed = p.id * 7 + 3, shared = art.shared, at = [Math.min(art.range[0] * near, art.range[1] * reach), art.range[1] * reach], C = Math.cos(p.yaw), S = Math.sin(p.yaw);
      const site: Site = { ground: (u, v) => map.height(p.x + u * C + v * S, p.z - u * S + v * C, -Infinity) - p.y, water: map.waterLevel - p.y };
      const add = (key: string, make: Maker, base: V3, v: number, s: number, dist: number[]) => once(key, () => { const g = [0, 1].map((lod) => make(base, v, s, lod, site).geometry()), ids = g.map((x) => kits.push(x) - 1); return { batch: made, steps: ids, cast: [ids[0], art.range[0] * reach, ids[1]], at: dist, high: g[0].boundingBox!.max.y }; });
      let model: Model, wreck: Model | null = null, base = p.half;
      if (shared) {
        const v = p.variant % shared.variants, s = Math.floor(hash01(p.id, 11) * (shared.seeds ?? 1)), key = `${p.kind}:${v}:${s}`;
        if (shared.base) base = shared.base;
        model = add(key, art.make, base, v, s * 13 + v + 1, at);
        if (art.wreck) wreck = add(`${key}:x`, art.wreck, base, v, s * 13 + v + 1, far(at, p));
      } else {
        model = add(`u:${p.id}`, art.make, p.half, p.variant, seed, at);
        if (art.wreck) wreck = add(`u:${p.id}:x`, art.wreck, p.half, p.variant, seed, far(at, p));
      }
      const size: V3 = [p.half[0] / base[0], p.half[1] / base[1], p.half[2] / base[2]];
      plans.push({ p, pose: p, fit: null, model, wreck, size, wreckSize: size });
    }
    const many = (b: Batch): number => plans.filter((i) => i.model.batch === b).length * 2 + 40, glazed = (i: { model: Model; wreck: Model | null }): boolean => !!(i.model.panes ?? i.wreck?.panes);
    this.batches = [new Batch(makeStructMaterial, true, kits, many(made)), new Batch((flat) => makeBakedMaterial(this.baked, flat), true, cast, many(poured)), new Batch(makePaneMaterial, false, glass, plans.filter(glazed).length * 2)];
    for (const m of models.values()) m.batch = this.batches[m.batch === made ? 0 : 1]!;
    for (const g of kits) g.dispose();
    for (const b of this.batches) this.stats.verts += b.mesh.geometry.getAttribute('position')?.count ?? 0;
    this.stats.propsMB = Math.round(this.baked.megabytes);
    this.due = new Float64Array(plans.length);
    for (const [n, plan] of plans.entries()) {
      const { p, model } = plan, light = 1 + (hash01(p.id, 5) - 0.5) * 0.16, warm = (hash01(p.id, 6) - 0.5) * 0.05, [tr, tg, tb] = tints[p.kind] ?? [1, 1, 1], tint: V3 = model.batch === this.batches[1] ? [tr * light * (1 + warm), tg * light, tb * light * (1 - warm)] : [1, 1, 1];
      const two = (b: Batch, ...c: number[]): Pair => [b.add(0, ...c), b.add(0, ...c)];
      const it: Item = { ...plan, ...(heftOf(p) ? { pose: { ...plan.pose } } : {}), r: Math.hypot(p.half[0], p.half[2]), down: false, gone: false, id: two(model.batch, ...tint), pane: glazed(plan) ? two(this.batches[2]!) : null, slot: 0, step: -1, next: -1, fade: 1, n, on: false, dim: false };
      this.items.push(it);
      if (!plan.still) this.byProp.set(p.id, it);
      if (covers(p, map.height(p.x, p.z, -Infinity))) this.tall.push(it);
      this.place(it, it.size, 0, null);
    }
    this.wires = new Map(([['pole', { points: WIRE_POINTS, half: 4, span: 62 }], ['pylon', { points: PYLON_POINTS, half: 11, span: 185 }], ['mast', { points: TRAM_WIRE, half: 3.9, span: 58 }]] as const).map(([kind, line]) => [kind, new Wires(props.filter((p) => p.kind === kind), map, line)]));
    this.group.add(...this.batches.map((b) => b.mesh), ...[...this.wires.values()].map((w) => w.mesh));
  }
  private matrix(it: Item, scale: V3, dy: number, turn: THREE.Quaternion | null) {
    if (!it.fit) return standMatrix(it.pose, scale, dy, turn, _m);
    const e = it.fit.elements;
    _m.copy(it.fit).setPosition(0, 0, 0);
    if (turn) _m.premultiply(_r.makeRotationFromQuaternion(turn));
    return _m.scale(_v.set(...scale)).setPosition(e[12], e[13] + dy, e[14]);
  }
  private place(it: Item, scale: V3, dy: number, turn: THREE.Quaternion | null) {
    this.matrix(it, scale, dy, turn);
    for (const id of it.id) it.model.batch.mesh.setMatrixAt(id, _m);
    for (const id of it.pane ?? []) this.batches[2].mesh.setMatrixAt(id, _m);
  }
  private show(it: Item, d: number, cut: boolean) {
    const { at, batch, cast } = it.model, far = at.length;
    let i = 0;
    while (i < far && d >= at[i] * (i < it.step ? 1 - HOLD : 1 + HOLD)) i++;
    if (it.gone) i = far;
    if (cut || it.step < 0) this.settle(it, i);
    else if (it.next < 0 && i !== it.step) { it.next = i; it.fade = 0; this.fading.add(it); this.blend(it); }
    const on = i < far || it.next >= 0;
    if (it.on !== on) { it.on = on; this.stats.structures += on ? 1 : -1; }
    it.dim = d >= cast[1] * (it.dim ? 1 - HOLD : 1 + HOLD);
    batch.cast(it.id[0], cast[it.dim ? 2 : 0], i < far);
    const calm = Math.min(i > 0 ? d - at[i - 1] * (1 - HOLD) : Infinity, i < far ? at[i] * (1 + HOLD) - d : Infinity, it.dim ? d - cast[1] * (1 - HOLD) : cast[1] * (1 + HOLD) - d);
    this.due[it.n] = it.gone ? Infinity : this.flown + Math.max(0, calm) / this.zoom;
  }
  private settle(it: Item, step: number) {
    this.draw(it, it.slot, step, 1);
    this.draw(it, it.slot === 0 ? 1 : 0, step, 0);
    it.step = step; it.next = -1; it.fade = 1;
    this.fading.delete(it);
  }
  private draw(it: Item, slot: 0 | 1, step: number, alpha: number) {
    it.model.batch.draw(it.id[slot], it.model.steps[step], alpha);
    if (it.pane) this.batches[2].draw(it.pane[slot], it.model.panes?.[step], alpha);
  }
  private blend(it: Item) {
    const share = Math.floor(it.fade * SHADES) / SHADES;
    this.draw(it, it.slot, it.step, keep(1 - share, false));
    this.draw(it, it.slot === 0 ? 1 : 0, it.next, share > 0 ? keep(share, true) : 0);
  }
  private dissolve(dt: number) {
    for (const it of this.fading) {
      it.fade += dt / FADE_S;
      if (it.fade < 1) { this.blend(it); continue; }
      it.slot = it.slot === 0 ? 1 : 0;
      this.settle(it, it.next);
      this.due[it.n] = 0;
    }
  }
  private become(it: Item, model: Model) {
    it.model = model;
    this.show(it, this.distance(it), true);
    let hull = this.hulls.get(model);
    if (!hull) this.hulls.set(model, (hull = hullOf(model.batch.mesh, model.steps[0])));
    this.press.add(it.p, hull, this.matrix(it, it.wreckSize, 0, null), this.topples(it.p), (...strip) => {
      for (const id of it.id) model.batch.press(id, strip);
      for (const id of it.pane ?? []) this.batches[2].press(id, strip);
    });
  }
  private bed(p: MapProp): number {
    const from = p.y + 0.3;
    let y = this.map.height(p.x, p.z, from - 1.5);
    for (const q of this.map.queryProps(p.x, p.z, 0.3, near)) if (q !== p && !this.map.fallen(q.id)) { const top = topOf(q); if (top <= from) y = Math.max(y, top); }
    return y;
  }
  relay(x: number, z: number, r: number) {
    for (const it of this.lying) {
      const { pose } = it;
      if (Math.hypot(pose.x - x, pose.z - z) > r + it.r) continue;
      const y = this.bed(pose);
      if (y > pose.y - 0.15 || it.fit) continue;
      it.pose = { ...pose, y };
      this.become(it, it.wreck!);
      this.place(it, it.wreckSize, 0, null);
    }
  }
  private topples(p: MapProp) { return !!(BAKED[p.kind] ?? PROP_ART[p.kind]!).topple; }
  private lay(it: Item, dx: number, dz: number) {
    const { p } = it, l = p.half[1] * 1.4, rise = (this.map.height(p.x + dx * l, p.z + dz * l) - p.y) / l;
    it.pose = { ...p, yaw: Math.atan2(-dz, dx), lean: [clamp(rise, -0.8, 0.8), 0] };
  }
  private distance(it: Item) { return (Math.hypot(it.p.x - this.eye.x, it.p.y - this.eye.y, it.p.z - this.eye.z) - it.r) * this.zoom; }
  private readonly fallen = (id: number) => {
    const a = this.anims.find((x) => x.it.p.id === id), end = this.rest.get(id);
    return a ? _q2.setFromAxisAngle(a.ax, a.angle) : end ?? _q2.identity();
  };
  shift(p: MapProp, old: boolean) {
    const it = this.byProp.get(p.id);
    if (!it || it.down) return;
    const { pose } = it, face = choose(p).about ? aboutFace(p) : p, to = { ...face, yaw: pose.yaw + turned(pose.yaw, face.yaw) }, way = Math.hypot(to.x - pose.x, to.z - pose.z), rolls = Math.abs((to.tip ?? 0) - (pose.tip ?? 0));
    if (way + rolls + Math.abs(to.y - pose.y) + Math.abs(to.yaw - pose.yaw) < 0.005) return;
    this.due[it.n] = 0;
    if (old) { this.slides.delete(it); it.pose = to; this.place(it, it.size, 0, null); return; }
    this.slides.set(it, { t: 0, time: tripS(rolls, pose.y - to.y), from: { ...pose }, to, hop: rolls ? 0.35 + 0.12 * way : 0 });
  }
  private slide(dt: number) {
    for (const [it, s] of this.slides) {
      s.t += dt;
      const k = Math.min(1, s.t / s.time), f = s.from, g = s.to, mix = (a = 0, b = 0) => a + (b - a) * k, drop = f.y - g.y;
      it.pose = { ...g, x: mix(f.x, g.x), z: mix(f.z, g.z), y: (drop > 0.5 ? f.y - drop * k * k : mix(f.y, g.y)) + s.hop * 4 * k * (1 - k), yaw: mix(f.yaw, g.yaw), tip: mix(f.tip, g.tip), lean: [mix(f.lean?.[0], g.lean?.[0]), mix(f.lean?.[1], g.lean?.[1])] };
      if (k >= 1) { it.pose = g; this.slides.delete(it); }
      this.place(it, it.size, 0, null);
    }
  }
  struck(propId: number, power: number, dx: number, dz: number) {
    const it = this.byProp.get(propId);
    if (!it || it.down || it.fit || this.shakes.size >= 32) return;
    const l = Math.hypot(dx, dz) || 1, angle = Math.min(0.06, power / Math.max(1, it.p.half[1]));
    if (angle > 0.001) this.shakes.set(it, { t: 0, power: angle, ax: new THREE.Vector3(dz / l, 0, -dx / l) });
  }
  private shake(dt: number) {
    for (const [it, s] of this.shakes) {
      s.t += dt;
      const k = 1 - s.t / SHAKE_S;
      if (k <= 0 || it.down) { this.shakes.delete(it); if (!it.down) this.place(it, it.size, 0, null); continue; }
      this.place(it, it.size, 0, _q2.setFromAxisAngle(s.ax, s.power * k * k * Math.sin(s.t * 38)));
    }
  }
  has(propId: number) { return this.byProp.has(propId); }
  destroy(propId: number, dir: V3 | null) {
    const it = this.byProp.get(propId);
    if (!it || it.down) return;
    it.down = true;
    const slid = this.slides.get(it);
    if (slid) { this.slides.delete(it); it.pose = slid.to; }
    if (it.pose.tip) it.pose = { ...it.pose, tip: 0 };
    const p = it.p, H = p.half[1] * 2;
    this.wires.get(p.kind)?.cut(p.id);
    let dx = dir?.[0] ?? 0, dz = dir?.[2] ?? 0;
    const l = Math.hypot(dx, dz), a = hash01(propId, 3) * Math.PI * 2;
    if (l < 0.01) { dx = Math.sin(a); dz = Math.cos(a); } else { dx /= l; dz /= l; }
    const topple = this.topples(p), reach = H * 0.7, rise = Math.atan2(this.map.height(p.x + dx * reach, p.z + dz * reach) - p.y, reach);
    const an: Anim = { it, t: 0, time: 0.7 + H * 0.12, mode: topple ? 'topple' : 'sink', ax: new THREE.Vector3(dz, 0, -dx), end: p.kind === 'hedgehog' ? 0.5 : clamp(Math.PI / 2 - rise - 0.02, 1, 2.1), rate: 0.3, angle: 0.02, extra: -1 };
    const span = !!p.deck || BAKED[p.kind] === undefined, bed = span || it.fit || topple ? p.y : this.bed(p), high = p.y - bed;
    if (high > 0.1) it.pose = { ...it.pose, y: bed };
    if (it.wreck && !span) this.lying.add(it);
    if (dir && high > RAISED_M && this.anims.length < 32) { this.anims.push({ ...an, mode: 'fall', time: Math.sqrt((2 * high) / 9.81), extra: -1 }); return; }
    this.breakUp(an, dir);
  }
  private breakUp(an: Anim, dir: V3 | null): void {
    const { it } = an, p = it.pose, H = p.half[1] * 2, topple = an.mode === 'topple';
    if (dir && !topple && !BAKED[p.kind]?.quiet && !RUBBLE.has(p.kind)) this.burst(p, dir);
    if (dir && it.wreck && !topple && (BAKED[p.kind] ? H < 5 : PRESSED.has(p.kind)) && this.anims.length < 32) {
      Object.assign(an, { mode: 'press', time: 0.3, extra: -1, rate: Math.max(1, (0.85 * H) / (it.wreck.high * it.wreckSize[1])) });
      this.become(it, it.wreck);
      this.place(it, [it.wreckSize[0], it.wreckSize[1] * an.rate, it.wreckSize[2]], 0, null);
      this.anims.push(an);
      return;
    }
    const instant = !dir || this.anims.length >= 32 || (!topple && (!it.wreck || H < 5 || p.deck));
    if (instant) { an.angle = an.end; this.finish(an); return; }
    if (it.wreck && an.mode === 'sink') { an.extra = it.wreck.batch.add(it.wreck.steps[0]); it.wreck.batch.cast(an.extra, it.wreck.cast[0], true); it.wreck.batch.mesh.setMatrixAt(an.extra, this.matrix(it, [it.wreckSize[0], 0.05, it.wreckSize[2]], 0, null)); }
    this.anims.push(an);
  }
  private finish(an: Anim) {
    const it = an.it;
    if (an.extra >= 0) it.wreck!.batch.remove(an.extra);
    if (an.mode === 'topple' && this.wires.has(it.p.kind)) this.rest.set(it.p.id, new THREE.Quaternion().setFromAxisAngle(an.ax, an.angle));
    if (it.wreck) {
      if (an.mode === 'topple') this.lay(it, -an.ax.z, an.ax.x);
      if (it.model !== it.wreck) this.become(it, it.wreck);
      this.place(it, it.wreckSize, 0, null);
    } else if (an.mode === 'sink') { it.gone = true; this.show(it, 0, true); }
    else {
      this.place(it, it.size, it.p.kind === 'pole' ? 0.12 : 0, _q2.setFromAxisAngle(an.ax, an.angle));
    }
  }
  private animate(dt: number) {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i], it = a.it, H = it.p.half[1] * 2;
      a.t += dt;
      let done = false;
      if (a.mode === 'fall') {
        if (a.t < a.time) { this.place(it, it.size, it.p.y - it.pose.y - 4.905 * a.t * a.t, null); continue; }
        this.anims.splice(i, 1);
        this.breakUp({ ...a, t: 0, time: 0.7 + H * 0.12, mode: 'sink' }, FALLEN);
        continue;
      }
      if (a.mode === 'press') {
        const k = Math.min(1, a.t / a.time);
        this.place(it, [it.wreckSize[0], it.wreckSize[1] * (1 + (a.rate - 1) * (1 - k * (2 - k))), it.wreckSize[2]], 0, null);
        done = k >= 1;
      } else if (a.mode === 'topple') {
        a.rate += dt * ((13 / H) * Math.sin(a.angle) + 0.15);
        a.angle += a.rate * dt;
        if (a.angle >= a.end) { a.angle = a.end; a.rate *= -0.15; done = Math.abs(a.rate) < 0.06 || it.wreck !== null; if (done && it.wreck && !BAKED[it.p.kind]?.quiet) this.burst(it.p, [a.ax.z * -0.5, 0, a.ax.x * 0.5]); }
        if (!done) this.place(it, it.size, 0, _q2.setFromAxisAngle(a.ax, a.angle));
      } else {
        const k = Math.min(1, a.t / a.time), shake = Math.sin(a.t * 47) * 0.012 * (1 - k);
        this.place(it, it.size, -H * 1.04 * k * k, _q2.setFromAxisAngle(a.ax, 0.13 * k * k + shake));
        const g = clamp((k - 0.35) / 0.5, 0, 1);
        if (a.extra >= 0) it.wreck!.batch.mesh.setMatrixAt(a.extra, this.matrix(it, [it.wreckSize[0], Math.max(0.05, g * (2 - g)) * it.wreckSize[1], it.wreckSize[2]], 0, null));
        done = k >= 1;
      }
      if (done) { this.finish(a); this.anims.splice(i, 1); }
    }
  }
  gather(x: number, z: number, reach: number): THREE.Object3D[] {
    for (const { p, r, id, model } of this.tall) model.batch.cover(id[0], Math.hypot(p.x - x, p.z - z) - r < reach);
    return this.batches.slice(0, 2).map((b) => { b.roofs = true; return b.mesh; });
  }
  release() { for (const b of this.batches) b.roofs = false; }
  update(cam: THREE.PerspectiveCamera, dt: number, renderer: THREE.WebGLRenderer, vehicles: Iterable<VehicleState> = []) {
    uploadPropAssets(renderer);
    this.baked.upload(renderer);
    if (dt > 0) { this.animate(dt); this.slide(dt); this.shake(dt); for (const w of this.wires.values()) w.update(dt, this.fallen); }
    this.press.update(dt, vehicles);
    const zoom = Math.tan((cam.fov * DEG) / 2) / Math.tan(31 * DEG);
    const way = this.eye.distanceTo(cam.position), turn = zoom / this.zoom, cut = way > JUMP_M || turn > JUMP_ZOOM || turn < 1 / JUMP_ZOOM;
    if (cut || turn !== 1) { this.zoom = zoom; this.due.fill(0); }
    this.flown += way;
    this.eye.copy(cam.position);
    this.dissolve(dt);
    for (let n = 0; n < this.due.length; n++) if (this.due[n] <= this.flown) { const it = this.items[n]; this.show(it, this.distance(it), cut); }
  }
  dispose() { for (const b of this.batches) b.dispose(); for (const w of this.wires.values()) w.dispose(); leaveBaked(this.baked); }
}
