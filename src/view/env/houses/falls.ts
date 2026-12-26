import * as THREE from 'three';
import { clamp } from '../../../core/math.ts';
import type { MapProp } from '../../../world/types.ts';
import type { SurfaceKind } from '../../../core/types/events.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { MATS } from '../../../world/structures/materials.ts';
import { toWorld } from '../../../world/structures/place.ts';
import type { Building, Cell } from '../../../world/structures/types.ts';
import { cave, thud } from '../../fx/calls.ts';
import { onHull, type Chunks, type Ground, type Stuff } from './chunks.ts';
import type { Form } from './forms.ts';
import { masonry, piece, type Masonry } from './masonry.ts';
import { COVER_LOOK, WALL_LOOK, surf } from './surfaces.ts';

const G = 9.81, KNOCK = 4;
const POURED = masonry(surf('concrete', { k: 0.85 }), surf('rubble'), 'concrete')!, LAID = masonry(surf('brick'), surf('brick_dark'), 'brick')!, HEWN = masonry(surf('ashlar'), surf('stone'), 'rock')!;

interface Slab { house: number; b: Building; k: number; cell: Cell; slot: number; d: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; turn: THREE.Quaternion; }
interface Heap { t: number; x: number; y: number; z: number; tonnes: number; surface: SurfaceKind; }

const TIMBER: Stuff = { out: surf('timber', { k: 1.1 }), core: surf('timber', { k: 1.7 }), surface: 'wood' }, BOARD: Stuff = { out: surf('boards', { k: 0.8 }), core: surf('timber', { k: 1.7 }), surface: 'wood' };
const IRON: Stuff = { out: surf('zinc', { k: 0.4 }), core: surf('zinc', { k: 0.3 }), surface: 'metal' };
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export interface Poses { data: Float32Array; free: number[]; set(house: number, cell: number, value: number): void; changed(): void; }
export type Landed = (at: V3, surface: SurfaceKind, tonnes: number) => void;

export class Falls {
  landed: Landed | null = null;
  private readonly slabs: Slab[] = [];
  private readonly chunks: Chunks;
  private readonly poses: Poses;
  private readonly ground: Ground;
  private readonly landing = new Map<number, Heap>();
  private readonly caving = new Map<number, { t: number; mass: number; lo: [number, number, number]; hi: [number, number, number]; surface: SurfaceKind }>();
  private readonly rich: number;
  constructor(chunks: Chunks, poses: Poses, ground: Ground, rich: number) { this.chunks = chunks; this.poses = poses; this.ground = ground; this.rich = rich; }
  get count(): number { return this.slabs.length; }

  start(b: Building, house: number, p: MapProp, k: number, dir: V3) {
    const cell = b.shape.cells[k], l = Math.hypot(...dir), f = l < 1.05 ? KNOCK : 1, [vx, vz] = [(dir[0] * b.c - dir[2] * b.s) * f, (dir[0] * b.s + dir[2] * b.c) * f], v = new THREE.Vector3(vx, dir[1] * f, vz);
    const falls = dir[1] < -0.2 && l > 0 && cell.mat !== 'glass' && cell.part !== 'window', slot = falls ? this.poses.free.pop() : undefined;
    if (slot === undefined) { this.poses.set(house, k, 0); this.shatter(b, house, cell, _p.set(0, 0, 0), _q.identity(), v, falls ? 1 : 2.4); return; }
    const flat = Math.hypot(vx, vz), tip = Math.min(0.7, flat * 0.3) / (flat || 1), high = Math.max(0, cell.c[1] - 1.4);
    this.slabs.push({ house, b, k, cell, slot, d: new THREE.Vector3(), v, q: new THREE.Quaternion(), w: new THREE.Vector3(vz * tip + rand(-0.16, 0.16), rand(-0.12, 0.12), -vx * tip + rand(-0.16, 0.16)).multiplyScalar(1 + high * 0.05), turn: new THREE.Quaternion().setFromAxisAngle(UP, cell.yaw) });
    this.pose(this.slabs[this.slabs.length - 1]);
    this.poses.set(house, k, slot + 2);
    this.gather(house, p, cell);
  }
  private gather(house: number, p: MapProp, cell: Cell): void {
    const r = Math.max(p.half[0], p.half[2]), lo: [number, number, number] = [p.x - r, p.y, p.z - r], hi: [number, number, number] = [p.x + r, p.y + 2 * p.half[1], p.z + r], c = this.caving.get(house), surface = MATS[cell.mat].surface;
    if (!c) { this.caving.set(house, { t: 0.12, mass: cell.massT, lo, hi, surface }); return; }
    if (cell.massT > 1) c.surface = surface;
    c.mass += cell.massT;
    for (let i = 0; i < 3; i++) { c.lo[i] = Math.min(c.lo[i], lo[i]); c.hi[i] = Math.max(c.hi[i], hi[i]); }
  }

  update(dt: number) {
    const h = Math.min(dt, 0.05);
    for (const [k, c] of this.caving) {
      if ((c.t -= dt) > 0) continue;
      this.caving.delete(k);
      const { lo, hi } = c;
      if (c.mass > 2.5) cave(c.surface, { x: (lo[0] + hi[0]) / 2, y: lo[1], z: (lo[2] + hi[2]) / 2, half: [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2], yaw: 0 }, clamp(0.5 + c.mass * 0.03, 0.6, 3));
    }
    for (const [k, c] of this.landing) if ((c.t -= dt) <= 0) { this.landing.delete(k); if (c.tonnes > 1.2) this.landed?.([c.x, c.y, c.z], c.surface, c.tonnes); }
    for (let i = 0; i < this.slabs.length;) if (this.step(this.slabs[i], h)) this.slabs.splice(i, 1); else i++;
    if (this.slabs.length) this.poses.changed();
    this.chunks.update(dt);
  }
  private pose(s: Slab) {
    const c = s.cell.c, o = s.slot * 8, d = this.poses.data;
    _v.set(c[0], c[1], c[2]).applyQuaternion(s.q);
    d[o] = s.q.x; d[o + 1] = s.q.y; d[o + 2] = s.q.z; d[o + 3] = s.q.w;
    d[o + 4] = c[0] + s.d.x - _v.x; d[o + 5] = c[1] + s.d.y - _v.y; d[o + 6] = c[2] + s.d.z - _v.z;
  }
  private step(s: Slab, h: number) {
    const { b, cell } = s;
    s.v.y -= G * h;
    s.d.addScaledVector(s.v, h);
    s.q.premultiply(_q.set((s.w.x * h) / 2, (s.w.y * h) / 2, (s.w.z * h) / 2, 1)).normalize();
    this.pose(s);
    const { x, y, z, w } = _t.multiplyQuaternions(s.q, s.turn), reach = Math.abs(2 * (x * y + w * z)) * cell.h[0] + Math.abs(1 - 2 * (x * x + z * z)) * cell.h[1] + Math.abs(2 * (y * z - w * x)) * cell.h[2];
    const [wx, wz] = toWorld(b, cell.c[0] + s.d.x, cell.c[2] + s.d.z), at = b.y + cell.c[1] + s.d.y, floor = -s.d.y > 0.8 ? this.ground.floor(s.house, wx, at - reach + 0.4, wz) : null, hull = this.chunks.hulls.length ? onHull(this.chunks.hulls, wx, wz, at - reach) : null, low = Math.max(this.ground.height(wx, wz, at - reach + 0.4), floor?.y ?? -Infinity, hull?.top ?? -Infinity);
    if (at - reach > low - 0.12) return false;
    const speed = Math.hypot(s.v.x, s.v.y, s.v.z), stuff = MATS[cell.mat].surface;
    this.poses.set(s.house, s.k, 0);
    this.poses.free.push(s.slot);
    this.shatter(b, s.house, cell, s.d, s.q, s.v.multiplyScalar(0.25), 1.1);
    thud(stuff, wx, low, wz, 2 * Math.max(cell.h[0], cell.h[2]), speed);
    const heap = this.landing.get(s.house) ?? { t: 0.3, x: wx, y: low, z: wz, tonnes: 0, surface: stuff };
    if (cell.massT > 1) heap.surface = stuff;
    heap.tonnes += cell.massT;
    this.landing.set(s.house, heap);
    return true;
  }

  private shatter(b: Building, house: number, cell: Cell, d: THREE.Vector3, q: THREE.Quaternion, v: THREE.Vector3, burst: number) {
    const { part, mat, form } = cell;
    if (mat === 'glass' || part === 'window' || part === 'balcony') return;
    const whole = _t.setFromAxisAngle(UP, b.yaw).multiply(q).multiply(new THREE.Quaternion().setFromAxisAngle(UP, cell.yaw)).clone(), pitch = cell.slope ? new THREE.Quaternion().setFromEuler(_e.set(-Math.atan(cell.slope), 0, 0, 'XYZ')) : null;
    const throwOut = (form: Form, x: number, y: number, z: number, hx: number, hy: number, hz: number, s: Stuff, turn?: THREE.Quaternion) => {
      _v.set(x, y, z).applyQuaternion(pitch ? _q.copy(whole).multiply(pitch) : whole);
      const [cx, cz] = toWorld(b, cell.c[0] + d.x, cell.c[2] + d.z), [ax, az] = [v.x * b.c + v.z * b.s, -v.x * b.s + v.z * b.c], k = burst;
      const o = pitch ? _q.copy(whole).multiply(pitch) : _q.copy(whole);
      if (turn) o.multiply(turn);
      this.chunks.add(form, cx + _v.x, b.y + cell.c[1] + d.y + _v.y, cz + _v.z, hx, hy, hz, o, [ax * rand(0.6, 1.15) + _v.x * 0.5 * k + rand(-k, k) * 0.6, v.y * rand(0.5, 1.1) + rand(0, k) * 0.7, az * rand(0.6, 1.15) + _v.z * 0.5 * k + rand(-k, k) * 0.6], 1.2 * burst, s, house);
    };
    const put = (x: number, y: number, z: number, hx: number, hy: number, hz: number, s: Stuff, turn?: THREE.Quaternion) => throwOut('block', x, y, z, hx, hy, hz, s, turn), lumps = (m: Masonry, hx: number, hy: number, hz: number) => this.lumps(throwOut, hx, hy, hz, m);
    const [hx, hy, hz] = cell.h, n = (len: number, unit: number) => Math.max(1, Math.round((len / unit) * Math.sqrt(this.rich)));
    if (form.t === 'roof' || part === 'roof') {
      const plane = form.t === 'roof' ? b.shape.planes[form.plane] : undefined, look = COVER_LOOK[plane?.cover ?? (mat === 'sheet' ? 'sheet' : mat === 'concrete' ? 'concrete' : 'tile')], run = hz * Math.hypot(1, cell.slope), skin: Stuff = { out: look.top, core: look.edge, surface: MATS[mat].surface };
      if (mat === 'concrete' || mat === 'plaster' || mat === 'adobe') { lumps(masonry(look.top, surf(mat === 'concrete' ? 'rubble' : mat === 'adobe' ? 'mudbrick' : 'stone'), MATS[mat].surface)!, hx, hy, hz); return; }
      const nx = n(2 * hx, mat === 'sheet' ? 1.3 : 0.95), nz = n(2 * run, mat === 'sheet' ? 1.9 : 0.8);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) put(((i + 0.5) / nx - 0.5) * 2 * hx, 0.05, ((j + 0.5) / nz - 0.5) * 2 * run, (hx / nx) * rand(0.7, 0.98), mat === 'sheet' ? 0.012 : 0.028, (run / nz) * rand(0.65, 0.98), skin);
      if (look.wood) for (let i = 0, m = n(2 * hx, 1.1); i < m; i++) put(((i + 0.5) / m - 0.5) * 2 * hx, -0.08, rand(-0.3, 0.3), 0.055, 0.075, run * rand(0.45, 0.95), TIMBER);
      return;
    }
    if (part === 'floor' || part === 'deck') {
      if (mat === 'concrete') { lumps(POURED, hx, Math.max(hy, 0.09), hz); return; }
      const along = hx > hz, len = along ? hx : hz, wide = along ? hz : hx, m = n(2 * wide, 0.7), turn = along ? new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2) : undefined;
      for (let i = 0; i < m; i++) { const o = ((i + 0.5) / m - 0.5) * 2 * wide, l = len * rand(0.35, 0.95); put(along ? 0 : o, -0.1, along ? o : 0, 0.06, 0.09, l, TIMBER, turn); put(along ? rand(-0.4, 0.4) : o, 0.05, along ? o : rand(-0.4, 0.4), (wide / m) * rand(0.3, 0.6), 0.016, len * rand(0.2, 0.6), BOARD, turn); }
      return;
    }
    if (form.t === 'rib') {
      const m = n(2 * hz * Math.hypot(1, cell.slope), 2.2), l = (hz * Math.hypot(1, cell.slope)) / m;
      for (let i = 0; i < m; i++) put(0, 0, ((i + 0.5) / m - 0.5) * 2 * l * m, 0.12, 0.23, l * rand(0.8, 0.97), IRON);
      if (form.bay) put(form.bay / 2, 0, -l * m, form.bay * rand(0.2, 0.42), 0.08, 0.1, IRON);
      return;
    }
    const wall = form.t === 'panel' || form.t === 'leaf' ? b.shape.walls[form.wall] : undefined, look = wall ? WALL_LOOK[cell.c[1] > (wall.levels[1] ?? 99) ? wall.upper : wall.look] : null;
    if (part === 'door') { put(0, 0, 0, hx * 0.95, hy * 0.95, 0.03, { out: surf('paint', { slot: 'paint' }), core: surf('timber', { k: 1.6 }), surface: 'wood' }); return; }
    if (mat === 'timber') {
      const s: Stuff = look ? { out: look.out, core: look.core, surface: 'wood' } : BOARD, m = n(2 * hx, 0.32), up = new THREE.Quaternion().setFromEuler(_e.set(Math.PI / 2, 0, 0, 'XYZ'));
      for (let i = 0; i < m; i++) put(((i + 0.5) / m - 0.5) * 2 * hx, rand(-0.2, 0.2) * hy, 0, (hx / m) * rand(0.5, 0.95), Math.min(hz, 0.05) * rand(0.4, 1), hy * rand(0.35, 0.95), s, up);
      return;
    }
    if (mat === 'sheet') { const s: Stuff = { out: look?.out ?? surf('corrugated'), core: surf('zinc', { k: 0.6 }), surface: 'metal' }, m = n(2 * hx, 1.3); for (let i = 0; i < m; i++) put(((i + 0.5) / m - 0.5) * 2 * hx, 0, 0, (hx / m) * 0.95, hy * rand(0.5, 0.95), 0.012, s); return; }
    lumps((look && masonry(look.out, look.core, MATS[mat].surface)) ?? (mat === 'brick' ? LAID : mat === 'concrete' ? POURED : HEWN), hx, hy, hz);
  }
  private lumps(put: (form: Form, x: number, y: number, z: number, hx: number, hy: number, hz: number, s: Stuff, turn?: THREE.Quaternion) => void, hx: number, hy: number, hz: number, m: Masonry) {
    const n = Math.round(clamp(24 * (8 * hx * hy * hz) ** 0.6, 5, 48) * this.rich), long = Math.max(hx, hy, hz), thick = Math.min(hx, hy, hz);
    for (let i = 0; i < n; i++) {
      const { form, half: [a, b, c], stuff } = piece(m, Math.random, clamp(long * 0.7, 0.5, 1.2), thick);
      put(form, rand(-0.95, 0.95) * hx, rand(-0.95, 0.95) * hy, form === 'slab' ? 0 : rand(-0.9, 0.9) * hz, a, b, c, stuff, form === 'slab' ? undefined : new THREE.Quaternion().setFromEuler(_e.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))));
    }
  }
}
