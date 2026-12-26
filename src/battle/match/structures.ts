import type { Vector3 } from 'three';
import { Rng, clamp } from '../../core/math.ts';
import type { BattleMap, CellKind, MapProp } from '../../world/types.ts';
import type { Crater, VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import { MATS, MAT_OF_KIND, loosened, pushesThrough, toLocal, type Building, type Loose } from '../../world/structures/index.ts';
import { KINDS } from '../../world/props/kinds.ts';
import { gapTo } from '../../world/props/shape.ts';
import { closingOn } from '../ground/collide.ts';
import { destroyProp, wound } from './blast.ts';
import { stepShoved } from './heavy.ts';
import { breach, faceM2, strengthOf, type Bite } from './breach.ts';
import { jolt } from './contact.ts';
import { emit, isAir, type Core, type VehRt } from './core.ts';

const STEP_S = 0.14, FIRE_STEP_S = 0.25, FIRE_CAP = 200, LIGHT_T = 20;
const TOUCH_M = 0.2;
const WAVE_MS = 480, WAVE_REACH = 1900;
const PATCH_M = 5.5, MOUND_MIN = 0.3, MOUND_MAX = 1.15, MOUND_CAP = 300;
const HEAVY = new Set<SurfaceKind>(['concrete', 'rock', 'brick']);

interface Site {
  b: Building;
  alive: Uint8Array;
  active: boolean;
  nextAt: number;
  px: number;
  pz: number;
  heap: Float32Array;
  risen: Float32Array;
  nx: number;
  nz: number;
}

export class Ruins {
  readonly sites = new Map<number, Site>();
  readonly active: Site[] = [];
  readonly fires = new Map<number, number>();
  readonly rng: Rng;
  readonly bites = new Map<number, Bite[]>();
  holes = 0;
  readonly shoved = new Map<number, { x: number; z: number; at: number }>();
  wave: { x: number; z: number; startAt: number; reach: number } | null = null;
  fireAt = 0;
  mounds = 0;
  constructor(seed: number) { this.rng = new Rng(seed ^ 0x9e3779b9); }
  reset() {
    this.sites.clear();
    this.active.length = 0;
    this.fires.clear();
    this.bites.clear();
    this.shoved.clear();
    this.wave = null;
    this.fireAt = this.mounds = this.holes = 0;
  }
}

const near: MapProp[] = [], loose: Loose[] = [];
const matOf = (p: MapProp) => MATS[MAT_OF_KIND[p.kind as CellKind]];
const burns = (p: MapProp) => (p.part ? matOf(p).burns : p.kind === 'hay' || p.kind === 'crate' || p.kind === 'fence');
const turn = (b: Building, x: number, z: number): [number, number] => [x * b.c + z * b.s, -x * b.s + z * b.c];

function siteOf(c: Core, index: number) {
  let s = c.ruins.sites.get(index);
  if (!s) {
    const b = c.map.buildings![index], [hx, , hz] = b.shape.half, nx = Math.max(1, Math.round((2 * hx) / PATCH_M)), nz = Math.max(1, Math.round((2 * hz) / PATCH_M));
    s = { b, alive: new Uint8Array(b.count).fill(1), active: false, nextAt: 0, px: 0, pz: 0, heap: new Float32Array(nx * nz), risen: new Float32Array(nx * nz), nx, nz };
    c.ruins.sites.set(index, s);
  }
  return s;
}

export function cellGone(c: Core, p: MapProp, dir: V3): void {
  const r = c.ruins, { of, cell } = p.part!, s = siteOf(c, of), q = s.b.shape.cells[cell], [hx, , hz] = s.b.shape.half;
  s.alive[cell] = 0;
  r.bites.delete(p.id);
  s.px = s.px * 0.7 + dir[0] * 0.3;
  s.pz = s.pz * 0.7 + dir[2] * 0.3;
  const i = clamp(Math.floor(((q.c[0] + hx) / (2 * hx)) * s.nx), 0, s.nx - 1), j = clamp(Math.floor(((q.c[2] + hz) / (2 * hz)) * s.nz), 0, s.nz - 1);
  s.heap[j * s.nx + i] += q.massT;
  if (s.active) return;
  s.active = true;
  s.nextAt = c.world.time + STEP_S;
  r.active.push(s);
}

export function deckGone(c: Core, p: MapProp): void {
  if (p.floe) return;
  const [hx, hy, hz] = p.half, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), radius = clamp(hz * 1.05 + 1, 3, 7), n = Math.max(1, Math.round((2 * hx) / (1.2 * radius)));
  if (HEAVY.has(KINDS[p.kind].surface) && hx * hz > 6) for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * 2 * hx, x = p.x + u * cs, z = p.z - u * sn;
    if (p.y - c.map.height(x, z, -Infinity) > 2) raise(c, x, z, radius, Math.min(0.9, 0.17 * radius, 0.35 + 0.5 * hy));
  }
  c.map.reopen?.(p.x, p.z, Math.hypot(hx, hz), c.world.destroyed);
}
function raise(c: Core, x: number, z: number, radius: number, high: number) {
  if (c.ruins.mounds >= MOUND_CAP) return false;
  for (const { def, v } of c.vehs.values()) if (def.kind === 'ground' && Math.hypot(v.pos.x - x, v.pos.z - z) < radius + 3) high = Math.min(high, MOUND_MIN);
  const crater: Crater = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, radius: Math.round(radius * 10) / 10, depth: -Math.round(high * 100) / 100 };
  c.ruins.mounds++;
  c.world.craters.push(crater);
  c.map.applyCrater(crater);
  emit(c, { t: 'crater', crater });
  return true;
}

function settle(c: Core, s: Site): void {
  const { b, alive } = s, r = c.ruins, { cells } = b.shape;
  loosened(b.shape, alive, toLocalDir(b, s.px, s.pz), loose);
  if (!loose.length) { quiet(c, s); return; }
  const fell = loose.map((l) => {
    const q = cells[l.cell];
    if (l.way) { const v = 0.6 + 0.62 * l.arm, [x, z] = turn(b, l.way[0] * v, l.way[1] * v); return { cell: l.cell, v: [x, -0.4, z] as V3 }; }
    const spin = 0.12 * r.rng.range(0.1, 0.9), [x, z] = turn(b, q.c[0] * spin + r.rng.range(-0.4, 0.4), q.c[2] * spin + r.rng.range(-0.4, 0.4));
    return { cell: l.cell, v: [x + s.px * 0.12, -0.6, z + s.pz * 0.12] as V3 };
  });
  for (const f of fell) destroyProp(c, b.first + f.cell, f.v);
  bury(c, b, fell);
  s.nextAt = c.world.time + STEP_S + r.rng.range(0, 0.12);
}
const toLocalDir = (b: Building, x: number, z: number): [number, number] => [x * b.c - z * b.s, x * b.s + z * b.c];

function quiet(c: Core, s: Site) {
  const { b, nx, nz, heap, risen } = s, [hx, , hz] = b.shape.half, w = (2 * hx) / nx, d = (2 * hz) / nz;
  s.active = false;
  s.px = s.pz = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, radius = clamp(0.68 * Math.hypot(w, d), 2.6, 7), high = Math.min(MOUND_MAX, 0.2 * radius, (0.6 * heap[k]) / (w * d)), up = high - risen[k];
      const [x, z] = turn(b, (i + 0.5) * w - hx, (j + 0.5) * d - hz);
      if (up >= MOUND_MIN && raise(c, b.x + x, b.z + z, radius, up)) risen[k] = high;
    }
  }
  c.map.reopen?.(b.x, b.z, Math.hypot(hx, hz), c.world.destroyed);
}

function bury(c: Core, b: Building, fell: readonly { cell: number }[]) {
  const [hx, , hz] = b.shape.half;
  for (const rt of c.vehs.values()) {
    if (rt.dead || rt.def.kind !== 'ground' || rt.def.massT >= LIGHT_T) continue;
    const [x, z] = toLocal(b, rt.v.pos.x, rt.v.pos.z);
    if (Math.abs(x) > hx + 2 || Math.abs(z) > hz + 2) continue;
    let k = 0;
    for (const f of fell) {
      const q = b.shape.cells[f.cell], fall = b.y + q.c[1] - q.h[1] - rt.v.pos.y - rt.def.dims[1], reach = Math.max(q.h[0], q.h[2]) + 1.2;
      if (fall >= 0 && Math.abs(x - q.c[0]) < reach && Math.abs(z - q.c[2]) < reach) k += (q.massT * (1 + fall)) / (rt.def.massT * 5);
    }
    if (k > 0.04) jolt(c, rt, Math.min(0.6, k), null);
  }
}

export function blastCells(c: Core, at: Vector3, tnt: number): void {
  if (!c.map.buildings?.length || tnt < 0.01) return;
  const root = Math.cbrt(tnt), scale = 0.27 * root, reach = Math.max(1.4 * root, scale * Math.cbrt(tnt / 0.05)), far = Math.max(reach, Math.min(70, scale * Math.cbrt(tnt / 0.0004))), r = c.ruins;
  for (const p of c.map.queryProps(at.x, at.z, far, near).slice()) {
    if (!p.part || c.world.destroyed.has(p.id)) continue;
    const gap = gapTo(p, at.x, at.y, at.z);
    if (gap > far || (gap > reach && p.kind !== 'glass_cell')) continue;
    const [hx, hy, hz] = p.half, force = tnt / (1 + ((gap + 0.25 * Math.hypot(hx, hy, hz)) / scale) ** 3) / p.hp, open = Math.min(0.9 * Math.sqrt((1.6 * tnt) / strengthOf(p)), 1.4 * root), cut = open * open - Math.max(0, gap - TOUCH_M) ** 2;
    if (force < 0.12 && cut < 0.02) continue;
    const dx = p.x - at.x, dy = p.y + hy - at.y, dz = p.z - at.z, l = Math.hypot(dx, dy, dz) || 1, v = clamp(5 * Math.sqrt(Math.max(force, 1.6 * tnt / p.hp / (1 + (gap / scale) ** 3))), 1.5, 24), way: V3 = [(dx / l) * v, (dy / l + 0.25) * v, (dz / l) * v];
    if (!wound(c, p, force >= 1 ? 1 : force < 0.12 ? 0 : force * 0.6, way) && !breach(c, p, at.x, at.y, at.z, Math.min(Math.PI * cut, 2 * faceM2(p)), way) && burns(p) && r.rng.chance(0.05)) ignite(c, p.id);
  }
  if (tnt < 0.3) return;
  for (const p of c.map.queryProps(at.x, at.z, 1.6 * root, near)) if (p.kind === 'hay' && r.rng.chance(0.3)) ignite(c, p.id);
}

export function trampleCells(c: Core, rt: VehRt): void {
  if (rt.def.kind !== 'ground' || rt.v.vel.lengthSq() < 0.25) return;
  const { v, def } = rt;
  for (const p of c.map.queryProps(v.pos.x, v.pos.z, Math.hypot(def.dims[0], def.dims[2]) / 2 + 0.5, near).slice()) {
    if (!p.part || c.world.destroyed.has(p.id)) continue;
    const closing = closingOn(v, def, p, 0.15);
    if (closing !== null && pushesThrough(def.massT * 1.1, closing + 1.5, p.crushT)) destroyProp(c, p.id, shove(v));
  }
}
export const shove = (v: VehicleState): V3 => [v.vel.x * 0.8, 0.4, v.vel.z * 0.8];
export const steersRound = (p: MapProp, v: VehicleState, def: GroundDef): boolean =>
  p.part ? p.solid && p.y < v.pos.y + def.dims[1] && p.y + 2 * p.half[1] > v.pos.y + 0.55 : p.crushT > def.massT && !(p.deck && p.y + 2 * p.half[1] < v.pos.y + 2);

export function insideCell(map: BattleMap, destroyed: ReadonlySet<number>, at: Vector3): boolean {
  return map.queryProps(at.x, at.z, 0.8, near).some((p) => p.part && p.solid && !destroyed.has(p.id) && gapTo(p, at.x, at.y, at.z) < 0.8);
}

export function ignite(c: Core, id: number): void {
  const f = c.ruins.fires;
  if (f.size >= FIRE_CAP || f.has(id) || c.world.destroyed.has(id)) return;
  const until = Math.round((c.world.time + c.ruins.rng.range(28, 65)) * 10) / 10;
  f.set(id, until);
  c.world.burning.set(id, until);
  emit(c, { t: 'burn', propId: id, until });
}
export function douse(c: Core, id: number): void {
  if (c.ruins.fires.delete(id)) c.world.burning.delete(id);
}
function stepFires(c: Core): void {
  const r = c.ruins, now = c.world.time;
  if (now < r.fireAt) return;
  r.fireAt = now + FIRE_STEP_S;
  for (const rt of c.vehs.values()) {
    const { v } = rt, hot = rt.dead ? !isAir(rt.def) && v.deathCause !== 'crew' && v.deathCause !== 'drowned' && now - v.diedAt < 40 : v.fire > 0;
    if (!hot || !r.rng.chance(0.03)) continue;
    const p = c.map.queryProps(v.pos.x, v.pos.z, 3.5, near).find((q) => q.y < v.pos.y + 4 && burns(q) && !c.world.destroyed.has(q.id));
    if (p) ignite(c, p.id);
  }
  if (!r.fires.size) return;
  const eager = c.world.weather.rain > 0.3 ? 0.012 : 0.03, spent: number[] = [], caught: number[] = [];
  for (const [id, until] of r.fires) {
    if (now >= until) { spent.push(id); continue; }
    if (!r.rng.chance(eager)) continue;
    const p = c.map.props[id]!, top = p.y + 2 * p.half[1] + 1.5;
    const next = c.map.queryProps(p.x, p.z, Math.hypot(p.half[0], p.half[2]) + 0.9, near).filter((q) => q.id !== id && burns(q) && !r.fires.has(q.id) && !c.world.destroyed.has(q.id) && q.y < top && q.y + 2 * q.half[1] > p.y - 0.8);
    if (next.length) caught.push(next[r.rng.int(next.length)].id);
  }
  for (const id of caught) ignite(c, id);
  for (const id of spent) { douse(c, id); destroyProp(c, id, [0, -0.3, 0]); }
}

export function startWave(c: Core, at: Vector3): void { c.ruins.wave = { x: at.x, z: at.z, startAt: c.world.time, reach: 0 }; }
const q8 = (v: number, n: number) => Math.round(v * n) / n;
function stepWave(c: Core) {
  const w = c.ruins.wave;
  if (!w) return;
  const from = w.reach, to = (c.world.time - w.startAt) * WAVE_MS;
  w.reach = to;
  if (from > WAVE_REACH) { c.ruins.wave = null; return; }
  for (const p of c.map.props) {
    const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz);
    if (d < from || d >= to || c.world.destroyed.has(p.id)) continue;
    const force = Math.max(0, 1 - d / WAVE_REACH);
    if (p.part ? p.hp > 6 * force * force && !(p.slope && force > 0.15) : !(p.hp <= (p.deck ? 600 * force * force : 30 * force))) continue;
    const a = q8(Math.atan2(dx, dz), 5), v = p.part ? Math.round(6 + 26 * force) : 1;
    destroyProp(c, p.id, [Math.sin(a) * v, p.part ? 0.2 * v : 0.2, Math.cos(a) * v]);
  }
}

export function stepStructures(c: Core): void {
  const r = c.ruins;
  stepWave(c);
  stepFires(c);
  stepShoved(c);
  for (let i = 0; i < r.active.length;) {
    const s = r.active[i];
    if (s.nextAt <= c.world.time) settle(c, s);
    if (s.active) i++; else r.active.splice(i, 1);
  }
}
