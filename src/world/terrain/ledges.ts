import type { MapProp } from '../types.ts';
import type { Pt } from './grid.ts';

export interface Ledge {
  prop: MapProp; sin: number; cos: number; half: number; depth: number; cap: number;
  foot: number;
  free: [boolean, boolean];
}

export interface Floor { x: number; z: number; sin: number; cos: number; hx: number; hz: number; round: boolean; y: number; heaped: boolean; }
interface Cell { i: number; j: number; ledges: Ledge[]; floors: Floor[]; }

const CELL = 8;
export const BANK = 0.85;
export const ledgeEnd = (l: Ledge, k: 1 | -1): number => (l.free[k > 0 ? 1 : 0] ? l.half - 0.25 : l.half);
export const bankFront = (l: Ledge): number => Math.max(BANK, (l.cap - l.foot) / (2 * l.prop.half[2]));

export const SLUMP = [-2.6, 1.3] as const;
export const slumped = (l: Ledge, level: number, w: number): number => level - (level - l.foot) * Math.min(1, Math.max(0, (w - SLUMP[0]) / (SLUMP[1] - SLUMP[0])));

export class Ledges {
  readonly list: Ledge[] = [];
  readonly floors: readonly Floor[];
  private readonly buried: Floor[] = [];
  private readonly cells = new Map<number, Cell>();
  private table: { i: number; j: number; w: number; d: number; list: (Cell | undefined)[] } = { i: 0, j: 0, w: 0, d: 0, list: [] };
  constructor(floors: readonly Floor[] = []) { this.floors = [...floors]; }
  get empty(): boolean { return !this.cells.size; }
  add(prop: MapProp, depth: number, cap: number, foot: number) {
    this.list.push({ prop, sin: Math.sin(prop.yaw), cos: Math.cos(prop.yaw), half: prop.half[0] + 0.15, depth, cap, foot, free: [false, false] });
  }
  floor(x: number, z: number, yaw: number, hx: number, hz: number, round: boolean, y: number, heaped: boolean) { (this.floors as Floor[]).push({ x, z, sin: Math.sin(yaw), cos: Math.cos(yaw), hx, hz, round, y, heaped }); }
  bury(x: number, z: number, r: number) {
    for (const f of this.floors) {
      if (f.heaped) continue;
      const dx = x - f.x, dz = z - f.z, u = Math.abs(dx * f.cos - dz * f.sin) - f.hx, w = Math.abs(dx * f.sin + dz * f.cos) - (f.round ? f.hx : f.hz);
      if (Math.hypot(Math.max(0, u), Math.max(0, w)) < r) { f.heaped = true; this.buried.push(f); }
    }
  }
  clean() { for (const f of this.buried) f.heaped = false; this.buried.length = 0; }
  close() {
    for (const l of this.list) this.file(l, 0);
    for (const l of this.list) l.free = [this.last(l, -1), this.last(l, 1)];
    this.cells.clear();
    for (const l of this.list) this.file(l, l.free[0] || l.free[1] ? (l.cap - l.foot) / BANK : 0);
    for (const f of this.floors) this.fill(f.x, f.z, f.cos, f.sin, f.hx, f.hz, (c) => c.floors.push(f));
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const { i, j } of this.cells.values()) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    if (this.empty) return;
    const w = i1 - i0 + 1, d = j1 - j0 + 1, list: (Cell | undefined)[] = new Array(w * d).fill(undefined);
    for (const c of this.cells.values()) list[(c.j - j0) * w + c.i - i0] = c;
    this.table = { i: i0, j: j0, w, d, list };
  }
  private last(l: Ledge, k: number) {
    const u = k * (l.half + 0.6), x = l.prop.x + u * l.cos - 0.4 * l.sin, z = l.prop.z - u * l.sin - 0.4 * l.cos;
    return !this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL))?.ledges.some((o) => {
      const dx = x - o.prop.x, dz = z - o.prop.z, w = dx * o.sin + dz * o.cos;
      return o !== l && Math.abs(dx * o.cos - dz * o.sin) < o.half + 0.3 && w < 1 && w > -1.8 && Math.abs(o.cap - l.cap) < 1.2;
    });
  }
  private file(l: Ledge, more: number) {
    const { sin, cos } = l, m = (SLUMP[1] - l.depth) / 2;
    this.fill(l.prop.x + sin * m, l.prop.z + cos * m, cos, sin, l.half + more, (SLUMP[1] + l.depth) / 2, (c) => c.ledges.push(l));
  }
  private fill(x: number, z: number, cos: number, sin: number, hx: number, hz: number, put: (c: Cell) => void) {
    const ax = Math.abs(cos), az = Math.abs(sin), rx = hx * ax + hz * az, rz = hx * az + hz * ax, e = (CELL / 2) * (ax + az);
    for (let j = Math.floor((z - rz) / CELL); j <= Math.floor((z + rz) / CELL); j++) for (let i = Math.floor((x - rx) / CELL); i <= Math.floor((x + rx) / CELL); i++) {
      const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z, k = i * 4096 + j;
      if (Math.abs(dx * cos - dz * sin) > hx + e || Math.abs(dx * sin + dz * cos) > hz + e) continue;
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, c = { i, j, ledges: [], floors: [] });
      put(c);
    }
  }
  private at(x: number, z: number) {
    const t = this.table, i = Math.floor(x / CELL) - t.i, j = Math.floor(z / CELL) - t.j;
    return i < 0 || j < 0 || i >= t.w || j >= t.d ? undefined : t.list[j * t.w + i];
  }
  earth(x: number, z: number, y: number, bare: (x: number, z: number) => number, gone: ReadonlySet<number>, from?: Pt) {
    const near = this.at(x, z);
    return near ? this.raise(near.ledges, x, z, y, bare, gone, from) : bare(x, z);
  }
  private raise(near: readonly Ledge[], x: number, z: number, y: number, bare: (x: number, z: number) => number, gone: ReadonlySet<number>, from?: Pt) {
    let h = bare(x, z);
    for (const l of near) {
      const dx = x - l.prop.x, dz = z - l.prop.z, w = dx * l.sin + dz * l.cos;
      if (l.cap <= h || w < -l.depth || w > SLUMP[1]) continue;
      const u = dx * l.cos - dz * l.sin, k = u < 0 ? -1 : 1, out = Math.abs(u) - ledgeEnd(l, k);
      if (out > 0 && (!l.free[k > 0 ? 1 : 0] || l.cap - out * BANK <= h)) continue;
      const down = gone.has(l.prop.id);
      if (w > (down ? SLUMP[1] : out > 0 ? l.prop.half[2] : 0)) continue;
      const drop = out <= 0 ? 0 : down ? out * BANK : Math.hypot(out * BANK, Math.max(0, w + l.prop.half[2]) * bankFront(l));
      if (l.cap - drop <= h) continue;
      const v = out > 0 ? u - k * out : u, level = Math.min(l.cap, bare(l.prop.x + v * l.cos - l.depth * l.sin, l.prop.z - v * l.sin - l.depth * l.cos)), top = (down ? slumped(l, level, w) : level) - drop;
      if (top <= h || top > y + 1.5) continue;
      h = top;
      if (!from) continue;
      let b = Math.min(w, 0);
      while (b > -l.depth && bare(l.prop.x + v * l.cos + b * l.sin, l.prop.z - v * l.sin + b * l.cos) < level - 0.015) b -= 0.4;
      from.x = l.prop.x + v * l.cos + (b - 0.9) * l.sin;
      from.z = l.prop.z - v * l.sin + (b - 0.9) * l.cos;
    }
    return h;
  }
  height(x: number, z: number, y: number, bare: (x: number, z: number) => number, gone: ReadonlySet<number>) {
    const near = this.at(x, z);
    if (!near) return bare(x, z);
    let h = this.raise(near.ledges, x, z, y, bare, gone);
    for (const f of near.floors) {
      if (f.y > y + 1.5 || (f.heaped && h > f.y)) continue;
      const dx = x - f.x, dz = z - f.z;
      if (f.round ? Math.hypot(dx, dz) < f.hx : Math.abs(dx * f.cos - dz * f.sin) < f.hx && Math.abs(dx * f.sin + dz * f.cos) < f.hz) h = f.y;
    }
    return h;
  }
}
