import * as THREE from 'three';
import type { Building, Cell, CellMat } from '../../../world/structures/types.ts';
import { drumOf, toWorld } from '../../../world/structures/place.ts';
import type { Chunks, Stuff } from './chunks.ts';
import { Lots } from './lots.ts';
import { tornEdge } from './material.ts';
import { COVER_LOOK, WALL_LOOK, surf } from './surfaces.ts';

export interface Rim { house: number; b: Building; x: number; y: number; z: number; r: number; through: readonly number[]; }
const RANGE = 170, MOVE = 6, MOST = 26, AT_ONCE = 500;
const ZERO = [0, 0, 0] as const, SKIN: Stuff = { out: surf('corrugated', { k: 0.8 }), core: surf('zinc'), surface: 'metal' }, IRON: Stuff = { out: surf('zinc', { hex: 0x8a5a3c, k: 0.9 }), core: surf('zinc', { hex: 0x8a5a3c }), surface: 'metal' }, TIN: Stuff = { out: surf('zinc'), core: surf('zinc'), surface: 'metal' }, SLAB: Stuff = { out: surf('rubble'), core: surf('rubble'), surface: 'concrete' };
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

const SOLID: Partial<Record<CellMat, Stuff>> = { sheet: TIN, brick: { out: surf('brick'), core: surf('brick_dark'), surface: 'brick' }, stone: { out: surf('ashlar'), core: surf('stone'), surface: 'rock' }, plaster: { out: surf('stucco'), core: surf('stone'), surface: 'brick' }, adobe: { out: surf('adobe'), core: surf('adobe'), surface: 'dirt' }, timber: { out: surf('timber'), core: surf('timber', { k: 1.7 }), surface: 'wood' } };
export const hollow = (q: Cell): boolean => q.form.t === 'block' && (q.form.look === 'tank' || q.form.look === 'pipe');
export const flat = (q: Cell): boolean => q.form.t === 'panel' || q.form.t === 'roof' || q.form.t === 'floor';
export const stacked = (q: Cell, o: Cell, y: number, r: number): boolean => o.form.t === 'block' && q.form.t === 'block' && o.form.look === q.form.look && Math.hypot(o.c[0] - q.c[0], o.c[2] - q.c[2]) < 0.05 && Math.abs(o.c[1] - y) < o.h[1] + 1.2 * r;
export function outward(q: Cell, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = x - q.c[0], dz = z - q.c[2], u = dx * c - dz * s, v = dx * s + dz * c, h = y - q.c[1] - q.slope * v, lies = drumOf(q);
  if (lies === 'y') out.set(u, 0, v); else if (lies === 'x') out.set(0, h, v); else { const a = Math.abs(u) / q.h[0], b = Math.abs(h) / q.h[1], d = Math.abs(v) / q.h[2]; out.set(a >= b && a >= d ? u : 0, b > a && b >= d ? h : 0, d > a && d > b ? v : 0); }
  if (out.lengthSq() < 1e-6) out.set(0, 1, 0);
  return out.set(out.x * c + out.z * s, out.y, -out.x * s + out.z * c).normalize();
}

export function brokenStuff({ shape }: Building, q: Cell): Stuff {
  if (hollow(q)) return SKIN;
  if (q.form.t === 'panel') { const w = shape.walls[q.form.wall]!, { out, core } = WALL_LOOK[q.c[1] > (w.levels[1] ?? 99) ? w.upper : w.look]; return q.mat === 'sheet' ? { out, core, surface: 'metal' } : { out: core, core, surface: q.mat === 'timber' ? 'wood' : 'brick' }; }
  if (q.form.t === 'roof') { const { top, edge } = COVER_LOOK[shape.planes[q.form.plane].cover]; return q.mat === 'sheet' ? { out: top, core: edge, surface: 'metal' } : { out: edge, core: edge, surface: q.mat === 'timber' || q.mat === 'tile' ? 'wood' : 'concrete' }; }
  return SOLID[q.mat] ?? SLAB;
}
export function facing(q: Cell, yaw: number, out: THREE.Quaternion): THREE.Quaternion {
  const flat = q.h[1] < q.h[2];
  return out.setFromEuler(_e.set(flat ? Math.PI / 2 - Math.atan(q.slope) : 0, yaw + q.yaw, 0, 'YXZ'));
}

export class Rims {
  get group(): THREE.Group { return this.chunks.group; }
  private readonly chunks: Chunks;
  private readonly list: Rim[] = [];
  private readonly from = new THREE.Vector3(0, -1e6, 0);
  private readonly stands: (house: number, cell: number) => boolean;
  private readonly lots: Lots<Rim>;
  constructor(chunks: Chunks, stands: (house: number, cell: number) => boolean) {
    this.chunks = chunks;
    this.stands = stands;
    this.lots = new Lots<Rim>(chunks, MOST, (o) => { this.lay(o); }, () => {});
  }
  set(rim: Rim) {
    const i = this.list.findIndex((o) => o.house === rim.house && o.x === rim.x && o.y === rim.y && o.z === rim.z);
    if (i < 0) this.list.push(rim); else { this.lots.drop(this.list[i]); this.list[i] = rim; }
    this.fell(rim.house);
    this.from.y = -1e6;
  }
  fell(house: number) { if (this.lots.touch((o) => o.house === house)) this.from.y = -1e6; }
  update(eye: THREE.Vector3) {
    if (!this.list.length || this.from.distanceToSquared(eye) < MOVE * MOVE) return;
    const far = (o: Rim) => { const [x, z] = toWorld(o.b, o.x, o.z); return Math.hypot(x - eye.x, z - eye.z); };
    if (this.lots.update(this.list.map((o) => ({ o, d: far(o) })).filter(({ d }) => d < RANGE).sort((a, c) => a.d - c.d).map(({ o }) => o), AT_ONCE)) this.from.copy(eye);
  }
  private lay({ house, b, x, y, z, r, through }: Rim) {
    let h = Math.imul(Math.round(x * 10) ^ 0x5bd1e995, 16777619) ^ Math.round(z * 10 + y * 31);
    const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9; h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; };
    const { cells, walls } = b.shape, up = through.filter((k) => this.stands(house, k)), first = cells[up[0]];
    if (!first) return;
    const wood = first.mat === 'timber', stuff = brokenStuff(b, first), thick = Math.min(...first.h), n = Math.round(Math.min(MOST, Math.max(7, (6.283 * r) / (wood ? 0.17 : 0.27))));
    const free = (px: number, py: number, pz: number) => up.some((k) => {
      const q = cells[k], c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = px - q.c[0], dz = pz - q.c[2], u = dx * c - dz * s, v = dx * s + dz * c;
      if (Math.abs(u) > q.h[0] || Math.abs(v) > q.h[2] + 0.02 || Math.abs(py - q.c[1] - q.slope * v) > q.h[1] + 0.02) return false;
      if (q.form.t !== 'panel' || !q.form.holes.length) return true;
      const w = walls[q.form.wall], at = (px - w.o[0]) * w.u[0] + (pz - w.o[1]) * w.u[1];
      return !q.form.holes.some((i) => { const o = w.openings[i]; return at > o.s0 && at < o.s1 && py > o.y0 && py < o.y1; });
    });
    const others = this.list.filter((o) => o.house === house && (o.x !== x || o.y !== y || o.z !== z) && Math.hypot(o.x - x, o.y - y, o.z - z) < o.r + 1.2 * r);
    const clear = (px: number, py: number, pz: number) => free(px, py, pz) && !others.some((o) => Math.hypot(px - o.x, py - o.y, pz - o.z) < o.r);
    facing(first, 0, _t);
    if (!flat(first)) { if (hollow(first)) this.tongues({ house, b, x, y, z, r, through }, first, stuff, () => true, rnd); else if (first.mat === 'concrete') this.bars({ house, b, x, y, z, r, through }, first, rnd); return; }
    if (first.mat === 'sheet') { this.tongues({ house, b, x, y, z, r, through }, first, stuff, clear, rnd); return; }
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.5) / n) * 6.283, e = r * (0.98 + 0.12 * rnd());
      _v.set(Math.cos(a) * e, Math.sin(a) * e, 0).applyQuaternion(_t);
      const px = x + _v.x, py = y + _v.y, pz = z + _v.z;
      if (!clear(px, py, pz)) continue;
      const [wx, wz] = toWorld(b, px, pz), side = ((Math.PI * r) / n) * (1.05 + 0.35 * rnd());
      facing(first, b.yaw, _q);
      if (wood) this.chunks.add('block', wx, b.y + py, wz, 0.045 + 0.05 * rnd(), 0.08 + 0.2 * rnd() * rnd(), thick * (0.5 + 0.45 * rnd()), _q, ZERO, 0, stuff, house, true, rnd());
      else {
        _q.multiply(new THREE.Quaternion().setFromEuler(_e.set((rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16, a + (rnd() - 0.5) * 0.3, 'ZYX')));
        this.chunks.add('block', wx, b.y + py, wz, 0.07 + 0.09 * rnd(), side, thick * (0.78 + 0.24 * rnd()), _q, ZERO, 0, stuff, house, true, rnd());
      }
    }
  }
  private bars({ house, b, x, y, z, r }: Rim, q: Cell, rnd: () => number) {
    const n = outward(q, x, y, z, _n), u = Math.abs(n.y) > 0.95 ? _u.set(1, 0, 0) : _u.crossVectors(UP, n).normalize(), v = _w.crossVectors(n, u), turn = _q2.setFromAxisAngle(UP, b.yaw), c = Math.cos(q.yaw), s = Math.sin(q.yaw);
    const within = (px: number, py: number, pz: number) => { const dx = px - q.c[0], dz = pz - q.c[2], e = dx * s + dz * c; return Math.abs(dx * c - dz * s) < q.h[0] + 0.01 && Math.abs(e) < q.h[2] + 0.01 && Math.abs(py - q.c[1] - q.slope * e) < q.h[1] - 0.02; };
    for (const [along, across] of [[u, v], [v, u]] as const) for (let off = -r + 0.1 * rnd() + 0.05; off < r; off += 0.16 + 0.03 * rnd()) {
      const reach = Math.sqrt(Math.max(0, r * r - off * off)) * 0.92;
      let [from, to] = [-reach, reach];
      if (rnd() < 0.35) { if (rnd() < 0.5) from *= -0.1; else to *= -0.1; }
      const at = (t: number): readonly [number, number, number] => [x + across.x * off + along.x * t, y + across.y * off + along.y * t, z + across.z * off + along.z * t];
      while (from < to && !within(...at(from))) from += 0.04;
      while (to > from && !within(...at(to))) to -= 0.04;
      if (to - from < 0.12) continue;
      const [px, py, pz] = at((from + to) / 2), out = 0.012 + (across === u ? 0.014 : 0), [wx, wz] = toWorld(b, px + n.x * out, pz + n.z * out);
      _q.setFromRotationMatrix(_m.makeBasis(_a.copy(along), _b.copy(across), _c.crossVectors(along, across))).premultiply(turn).multiply(_q3.setFromEuler(_e.set(0, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.16, 'XYZ')));
      this.chunks.add('block', wx, b.y + py + n.y * out, wz, (to - from) / 2, 0.011, 0.011, _q, ZERO, 0, IRON, house, true, rnd());
    }
  }
  private tongues({ house, b, x, y, z, r }: Rim, q: Cell, stuff: Stuff, clear: (x: number, y: number, z: number) => boolean, rnd: () => number) {
    const drum = hollow(q), n = drum ? outward(q, x, y, z, _n) : _n.set(0, 0, 1).applyQuaternion(_t), wall = q.form.t === 'panel' ? b.shape.walls[q.form.wall] : null;
    if (!drum && (wall ? n.x * wall.n[0] + n.z * wall.n[1] < 0 : n.y < 0)) n.negate();
    const u = Math.abs(n.y) > 0.95 ? _u.set(1, 0, 0) : _u.crossVectors(UP, n).normalize(), v = _w.crossVectors(n, u), skin = drum ? -0.04 : Math.min(...q.h) - (x - q.c[0]) * n.x - (z - q.c[2]) * n.z - (wall ? 0 : (y - q.c[1]) * n.y), into = rnd() < 0.75 ? -1 : 1, turn = _q2.setFromAxisAngle(UP, b.yaw);
    const edges = Array.from({ length: 72 }, (_, i) => tornEdge((i / 72) * 6.283, x, y, z));
    for (let i = 0; i < 72; i++) {
      const { edge, point } = edges[i];
      if (point > edges[(i + 71) % 72].point || point >= edges[(i + 1) % 72].point) continue;
      const a = (i / 72) * 6.283, c = Math.cos(a), s = Math.sin(a), wide = r * (0.22 + 0.16 * rnd()), long = Math.min(0.34, r * (0.2 + 0.42 * rnd())), lean = 0.15 + 0.5 * rnd(), skip = rnd() < 0.15;
      _v.set(u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s);
      if (skip || !clear(x + _v.x * r * 1.2, y + _v.y * r * 1.2, z + _v.z * r * 1.2)) continue;
      const along = _a.copy(n).multiplyScalar(into).addScaledVector(_v, -lean).normalize(), away = _b.copy(_v).addScaledVector(along, -_v.dot(along)).normalize(), side = _c.crossVectors(along, away);
      _q.setFromRotationMatrix(_m.makeBasis(side, along, away)).premultiply(turn);
      const e = r * edge, px = x + _v.x * e + n.x * skin + along.x * long, py = y + _v.y * e + n.y * skin + along.y * long, pz = z + _v.z * e + n.z * skin + along.z * long, [wx, wz] = toWorld(b, px, pz);
      this.chunks.add('tongue', wx, b.y + py, wz, wide, long, long * (0.3 + 0.7 * rnd()), _q, ZERO, 0, stuff, house, true, rnd());
    }
  }
  dispose() { this.chunks.dispose(); }
}
