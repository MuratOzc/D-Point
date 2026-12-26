import * as THREE from 'three';
import type { SurfaceKind } from '../../../core/types/events.ts';
import { clamp } from '../../../core/math.ts';
import { thud } from '../../fx/calls.ts';
import { castNear, registerDynamicShadow, unregisterDynamicShadow } from '../sky/csm.ts';
import { FORMS, formOf, type Form } from './forms.ts';
import { SLOTS, layerOf, metalOf, type Surf } from './surfaces.ts';

const G = 9.81, PILE_M = 0.8, PILE_MAX = 1.15, STEP = 1 / 60, SINK = 0.76, TIP = 9, STEEP = 0.8;
export interface Stuff { out: Surf; core: Surf; surface: SurfaceKind; whole?: true; }
export interface Hull { x: number; z: number; fx: number; fz: number; hw: number; hl: number; top: number; }
export interface Ground { height(x: number, z: number, y: number): number; floor(house: number, x: number, y: number, z: number): { y: number; cell: number } | null; indoors(x: number, z: number, but: number): boolean; }

export function onHull(hulls: readonly Hull[], x: number, z: number, y: number): Hull | null {
  for (const h of hulls) { const dx = x - h.x, dz = z - h.z; if (y < h.top + 0.1 && y > h.top - 1.4 && Math.abs(dx * h.fx + dz * h.fz) < h.hl && Math.abs(dx * h.fz - dz * h.fx) < h.hw) return h; }
  return null;
}

export interface Chunk {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number;
  q: THREE.Quaternion; hx: number; hy: number; hz: number;
  moving: boolean; hits: number;
  side: number; tilt: number; tip: number; up: THREE.Vector3;
  on: number;
  house: number;
  surface: SurfaceKind;
  body: Body;
  i: number;
  slack: number;
  act: number;
  cell: number;
}
interface Body { mesh: THREE.InstancedMesh; look: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute; list: Chunk[]; free: Chunk[]; next: number; poses: Span; looks: Span; }
type Span = [from: number, to: number];
const widen = (s: Span, i: number) => { if (i < s[0]) s[0] = i; if (i > s[1]) s[1] = i; };
function post(a: THREE.InstancedBufferAttribute, s: Span) {
  a.addUpdateRange(s[0] * a.itemSize, (s[1] - s[0] + 1) * a.itemSize);
  a.needsUpdate = true;
}
type Shares = Partial<Record<Form, number>>;
const SHARE: Shares = { block: 0.7, stone: 0.6, slab: 0.14 };
const SIDES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)] as const, UP = SIDES[1], _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _d = new THREE.Quaternion();

export class Chunks {
  readonly group = new THREE.Group();
  private readonly list: Chunk[] = [];
  private readonly active: Chunk[] = [];
  private readonly grid = new Map<number, Chunk[]>();
  private readonly share: Shares;
  private readonly bodies: Partial<Record<Form, Body>>;
  private readonly pile = new Map<number, number>();
  private readonly ground: Ground;
  private acc = 0;
  private lot: Chunk[] | null = null;
  moving = 0;
  hulls: readonly Hull[] = [];
  constructor(cap: number, material: THREE.Material, depth: THREE.Material, ground: Ground, share: Shares = SHARE) {
    this.ground = ground;
    this.share = share;
    this.bodies = Object.fromEntries(FORMS.filter((form) => share[form]).map((form): [Form, Body] => {
      const g = formOf(form), n = Math.ceil(cap * share[form]!), [look, tint] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
      g.setAttribute('aLook', look);
      g.setAttribute('aHue', tint);
      const mesh = Object.assign(new THREE.InstancedMesh(g, material, n), { castShadow: true, receiveShadow: true, boundingSphere: new THREE.Sphere(new THREE.Vector3(), Infinity), count: 0, customDepthMaterial: depth });
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      castNear(mesh);
      this.group.add(mesh);
      return [form, { mesh, look, tint, list: [], free: [], next: 0, poses: [Infinity, -1], looks: [Infinity, -1] }];
    }));
    registerDynamicShadow(this.group);
  }
  get size(): number { return this.list.length; }
  fits(n: number) { return FORMS.every((f) => { const b = this.bodies[f]; return !b || b.list.length - b.free.length + n * this.share[f]! <= b.mesh.instanceMatrix.count; }); }
  private static cellKey(x: number, z: number) { return (Math.floor(x / 8) + 2048) * 4096 + Math.floor(z / 8) + 2048; }
  private wake(c: Chunk) {
    if (c.act >= 0) return;
    this.unindex(c);
    c.moving = true;
    c.act = this.active.length;
    this.active.push(c);
    this.moving = this.active.length;
  }
  private sleep(c: Chunk) {
    c.moving = false;
    const idx = c.act;
    if (idx >= 0) {
      const last = this.active.pop()!;
      if (idx < this.active.length) { this.active[idx] = last; last.act = idx; }
      c.act = -1;
      this.moving = this.active.length;
    }
    this.index(c);
  }
  private index(c: Chunk) {
    if (c.hx <= 0 && c.hy <= 0 && c.hz <= 0) { this.unindex(c); return; }
    const k = Chunks.cellKey(c.x, c.z);
    if (c.cell === k) return;
    this.unindex(c);
    let arr = this.grid.get(k);
    if (!arr) this.grid.set(k, arr = []);
    arr.push(c);
    c.cell = k;
  }
  private unindex(c: Chunk) {
    const k = c.cell;
    if (k !== k) return;
    c.cell = NaN;
    const arr = this.grid.get(k);
    if (!arr) return;
    const i = arr.indexOf(c);
    if (i >= 0) { const last = arr.pop()!; if (i < arr.length) arr[i] = last; if (!arr.length) this.grid.delete(k); }
  }
  gather(lay: () => void): Chunk[] { const lot: Chunk[] = (this.lot = []); lay(); this.lot = null; return lot; }
  free(lot: readonly Chunk[]) {
    for (const c of lot) {
      if (c.act >= 0) {
        const idx = c.act, last = this.active.pop()!;
        if (idx < this.active.length) { this.active[idx] = last; last.act = idx; }
        c.act = -1;
        this.moving = this.active.length;
      }
      this.unindex(c);
      c.moving = false; c.x = 1e6; c.hx = c.hy = c.hz = 0;
      this.put(c);
      c.body.free.push(c);
    }
  }
  private slot(b: Body) {
    const cap = b.mesh.instanceMatrix.count, spare = b.free.pop();
    if (spare) return spare;
    if (b.list.length < cap) { const c = { q: new THREE.Quaternion(), up: new THREE.Vector3(), body: b, i: b.list.length, act: -1, cell: NaN } as Chunk; b.list.push(c); this.list.push(c); b.mesh.count = b.list.length; return c; }
    if (this.lot) return null;
    b.next = (b.next + 1) % cap;
    return b.list[b.next];
  }
  add(form: Form, x: number, y: number, z: number, hx: number, hy: number, hz: number, q: THREE.Quaternion, v: readonly [number, number, number], spin: number, s: Stuff, house: number, rest = false, seed = Math.random()) {
    const b = this.bodies[form]!, c = this.slot(b), r = () => (Math.random() - 0.5) * 2 * spin, slot = SLOTS.indexOf(s.out.slot) + Math.round(metalOf(s.out.layer) * 100) * 8;
    if (!c) return;
    this.lot?.push(c);
    if (c.act >= 0) {
      const idx = c.act, last = this.active.pop()!;
      if (idx < this.active.length) { this.active[idx] = last; last.act = idx; }
      c.act = -1;
    }
    this.unindex(c);
    c.x = x; c.y = y; c.z = z; c.vx = v[0]; c.vy = v[1]; c.vz = v[2];
    c.wx = r(); c.wy = r() * 0.6; c.wz = r();
    c.hx = hx; c.hy = hy; c.hz = hz;
    c.moving = !rest; c.hits = 0; c.side = -1; c.tilt = 0; c.tip = 0; c.on = -1; c.house = house; c.surface = s.surface; c.slack = form === 'slab' ? 0.45 : 0.16;
    c.q.copy(q);
    c.up.copy(UP);
    b.look.setXYZW(c.i, layerOf(s.out.layer), layerOf(s.core.layer), seed, (house + 1 || 0.6) * (s.surface === 'wood' || s.surface === 'metal' ? -1 : 1));
    b.tint.setXYZW(c.i, s.out.c[0], s.out.c[1], s.out.c[2], s.whole ? -1 - slot : slot);
    widen(b.looks, c.i);
    if (!rest) this.wake(c); else { this.moving = this.active.length; this.index(c); }
    this.put(c);
  }
  private put(c: Chunk) { c.body.mesh.setMatrixAt(c.i, _m.compose(_p.set(c.x, c.y, c.z), c.q, _s.set(c.hx, c.hy, c.hz))); widen(c.body.poses, c.i); }
  done() {
    for (const b of Object.values(this.bodies)) {
      if (b.poses[1] >= 0) { post(b.mesh.instanceMatrix, b.poses); b.poses = [Infinity, -1]; }
      if (b.looks[1] >= 0) { post(b.look, b.looks); post(b.tint, b.looks); b.looks = [Infinity, -1]; }
    }
  }
  private static key(x: number, z: number) { return (Math.floor(x / PILE_M) + 8192) * 16384 + Math.floor(z / PILE_M) + 8192; }

  update(dt: number) {
    if (!this.active.length) { this.acc = 0; return; }
    this.acc = Math.min(this.acc + dt, 4 * STEP);
    const n = Math.floor(this.acc / STEP);
    if (!n) return;
    this.acc -= n * STEP;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const c = this.active[i];
      for (let k = 0; k < n && c.moving; k++) this.step(c, STEP);
      this.put(c);
      if (!c.moving) this.sleep(c);
    }
  }
  private static reach(c: Chunk) { _a.copy(c.up).applyQuaternion(_d.copy(c.q).invert()); return (Math.abs(_a.x) * c.hx + Math.abs(_a.y) * c.hy + Math.abs(_a.z) * c.hz) / c.up.y; }
  private static deep(c: Chunk) { return Chunks.reach(c) * (Math.min(c.hx, c.hy, c.hz) < 0.05 ? 1 : SINK); }
  private step(c: Chunk, h: number) {
    if (c.side >= 0) { this.tip(c, h); return; }
    c.vy -= G * h;
    c.x += c.vx * h; c.y += c.vy * h; c.z += c.vz * h;
    c.q.premultiply(_d.set((c.wx * h) / 2, (c.wy * h) / 2, (c.wz * h) / 2, 1)).normalize();
    if (c.vy > 0) return;
    const reach = Chunks.reach(c);
    const hull = this.hulls.length ? onHull(this.hulls, c.x, c.z, c.y - reach * 0.85) : null;
    if (hull && c.y > hull.top - 0.7) {
      const side = Math.sign((c.x - hull.x) * hull.fz - (c.z - hull.z) * hull.fx) || 1, out = 1.1 + Math.random();
      if (c.hits++ === 0 && c.vy < -3 && c.hx + c.hz > 0.35) thud('metal', c.x, hull.top, c.z, 2 * Math.max(c.hx, c.hz), -c.vy);
      c.y = Math.max(c.y, hull.top + reach * 0.85);
      c.vy = Math.max(0.5, -c.vy * 0.2);
      c.vx = c.vx * 0.5 + hull.fz * side * out; c.vz = c.vz * 0.5 - hull.fx * side * out;
      return;
    }
    const key = Chunks.key(c.x, c.z), heap = this.pile.get(key) ?? 0, floor = this.ground.floor(c.house, c.x, c.y, c.z), base = floor ? floor.y : this.ground.height(c.x, c.z, c.y) + heap, low = c.y - Chunks.deep(c);
    if (low > base) return;
    const speed = -c.vy;
    if (c.hits++ === 0 && speed > 2 && c.hx + c.hz > 0.35) thud(c.surface, c.x, base, c.z, 2 * Math.max(c.hx, c.hz), speed);
    c.y += (base - low) * (speed > 1.2 ? 1 : 0.5);
    if (speed > 1.3 && c.hits < 5) {
      c.vy = speed * 0.22; c.vx *= 0.55; c.vz *= 0.55;
      c.wx = c.wx * 0.5 + c.vz * 0.6 + (Math.random() - 0.5) * 2; c.wz = c.wz * 0.5 - c.vx * 0.6 + (Math.random() - 0.5) * 2; c.wy *= 0.5;
      return;
    }
    c.vx = c.vy = c.vz = 0;
    c.on = floor ? floor.cell : -1;
    this.choose(c, !floor);
    c.y = base + Chunks.deep(c);
    if (!floor) this.pile.set(key, Math.min(PILE_MAX, heap + (6 * c.hx * c.hy * c.hz) / Math.max(PILE_M * PILE_M, (4 * c.hx * c.hy * c.hz) / Math.min(c.hx, c.hy, c.hz))));
  }
  private choose(c: Chunk, slope: boolean) {
    const thin = Math.min(c.hx, c.hy, c.hz), big = Math.max(c.hx, c.hy, c.hz), e = clamp(big * 0.7, 0.2, 1);
    if (slope) {
      const g = this.ground, inv = 1 / (2 * e);
      const fx = clamp((g.height(c.x - e, c.z, c.y) - g.height(c.x + e, c.z, c.y)) * inv, -STEEP, STEEP);
      const fz = clamp((g.height(c.x, c.z - e, c.y) - g.height(c.x, c.z + e, c.y)) * inv, -STEEP, STEEP);
      c.up.set(fx, 1, fz).normalize();
    } else c.up.copy(UP);
    let best = -1;
    const lim = thin * 1.5;
    for (let i = 0; i < 3; i++) {
      const v = i === 0 ? c.hx : i === 1 ? c.hy : c.hz;
      if (v > lim) continue;
      const up = Math.abs(_a.copy(SIDES[i]).applyQuaternion(c.q).dot(c.up));
      if (up > best) { best = up; c.side = i; }
    }
    c.tilt = thin < 0.05 ? 0.02 + Math.random() * 0.04 : Math.random() * c.slack;
    c.tip = 0.6;
  }
  private tip(c: Chunk, h: number) {
    const foot = c.y - Chunks.deep(c);
    _a.copy(SIDES[c.side]).applyQuaternion(c.q);
    if (_a.dot(c.up) < 0) _a.negate();
    const left = Math.acos(Math.min(1, _a.dot(c.up))) - c.tilt, turn = Math.min(left, (c.tip += TIP * h) * h);
    if (turn > 0) c.q.premultiply(_d.setFromAxisAngle(_b.crossVectors(_a, c.up).normalize(), turn)).normalize();
    c.y = foot + Chunks.deep(c);
    if (left > turn) return;
    c.moving = false;
    c.side = -1;
  }
  drop(cell: number) {
    for (const c of this.list) if (c.on === cell) { c.on = c.side = -1; c.hits = 1; c.vy = -0.3; this.wake(c); }
  }
  shake(x: number, z: number, r: number) {
    const i0 = Math.floor((x - r) / 8), i1 = Math.floor((x + r) / 8), j0 = Math.floor((z - r) / 8), j1 = Math.floor((z + r) / 8), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const arr = this.grid.get((i + 2048) * 4096 + j + 2048);
      if (!arr) continue;
      for (let k = arr.length - 1; k >= 0; k--) {
        const c = arr[k];
        if (c.on >= 0) continue;
        const dx = c.x - x, dz = c.z - z;
        if (dx * dx + dz * dz > r2) continue;
        const key = Chunks.key(c.x, c.z);
        if (c.y - Chunks.deep(c) - this.ground.height(c.x, c.z, c.y) <= (this.pile.get(key) ?? 0) + 0.1) continue;
        this.pile.delete(key);
        c.side = -1; c.hits = 1; c.vx = 0; c.vy = -0.3; c.vz = 0;
        this.wake(c);
      }
    }
  }
  relay(x: number, z: number, r: number) {
    const i0 = Math.floor((x - r) / 8), i1 = Math.floor((x + r) / 8), j0 = Math.floor((z - r) / 8), j1 = Math.floor((z + r) / 8), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const arr = this.grid.get((i + 2048) * 4096 + j + 2048);
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const c = arr[k];
        if (c.on >= 0) continue;
        const dx = c.x - x, dz = c.z - z;
        if (dx * dx + dz * dz > r2) continue;
        this.pile.delete(Chunks.key(c.x, c.z));
        c.y = this.ground.height(c.x, c.z, c.y + r) + Math.min(c.hx, c.hy, c.hz) * 0.6;
        this.put(c);
      }
    }
  }
  crush({ x, z, fx, fz, hw, hl }: Hull) {
    if (!this.grid.size) return;
    const rad = Math.hypot(hw, hl);
    const i0 = Math.floor((x - rad) / 8), i1 = Math.floor((x + rad) / 8), j0 = Math.floor((z - rad) / 8), j1 = Math.floor((z + rad) / 8);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const arr = this.grid.get((i + 2048) * 4096 + j + 2048);
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const c = arr[k];
        if (c.on >= 0) continue;
        const dx = c.x - x, dz = c.z - z;
        if (Math.abs(dx * fx + dz * fz) > hl || Math.abs(dx * fz - dz * fx) > hw) continue;
        const low = this.ground.height(c.x, c.z, c.y);
        if (c.y < low + 0.07) continue;
        c.y = low + 0.05;
        this.pile.delete(Chunks.key(c.x, c.z));
        this.put(c);
      }
    }
  }
  dispose() { unregisterDynamicShadow(this.group); for (const { mesh } of Object.values(this.bodies)) { mesh.geometry.dispose(); mesh.dispose(); } }
}
