import type { MapProp } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { Holes } from '../structures/holes.ts';
import { ROAM_M, heftOf } from './heft.ts';
import { KINDS } from './kinds.ts';
import { PLANTS, isPlant } from './plants.ts';
import { boundsOf, castShape, fitShapes, met, reshape, shapeOf, type Bounds, type Shape } from './shape.ts';

const HALF = 6656, CELL = 32, N = (2 * HALF) / CELL, STRIDE = 10;

export class PropGrid {
  private readonly props: readonly MapProp[];
  private readonly start = new Int32Array(N * N + 1);
  private readonly items: Int32Array;
  private readonly d: Float64Array;
  private readonly shapes: (Shape | null)[];
  private readonly flag: Uint8Array;
  private readonly crowns: Float32Array;
  private readonly seen: Int32Array;
  private stamp = 0;
  readonly holes = new Holes();
  private readonly n: [number, number, number] = [0, 0, 0];
  constructor(props: readonly MapProp[]) {
    this.props = props;
    this.d = new Float64Array(props.length * STRIDE);
    this.flag = new Uint8Array(props.length);
    this.seen = new Int32Array(props.length);
    this.crowns = new Float32Array(props.length * 3);
    fitShapes(props);
    this.shapes = props.map(shapeOf);
    const count = new Int32Array(N * N), box: number[] = [], b0: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 };
    props.forEach((p, k) => {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), o = k * STRIDE, kind = KINDS[p.kind], leafy = !!kind.leafy;
      const { x, z, hx, hz, y0, y1 } = this.shapes[k] ? boundsOf(p, b0) : { x: p.x, z: p.z, hx: p.half[0], hz: p.half[2], y0: p.y, y1: p.y + 2 * p.half[1] }, box1 = !this.shapes[k];
      this.d.set([x, z, c, s, hx, hz, y0, y1, box1 ? p.slope ?? p.lean?.[1] ?? 0 : 0, box1 ? p.lean?.[0] ?? 0 : 0], o);
      this.flag[k] = (p.solid ? 1 : 0) | (kind.soft && p.crushT <= 15 ? 2 : 0) | (leafy ? 4 : 0);
      const plant = isPlant(p.kind) ? PLANTS[p.kind] : null, k1 = plant ? p.half[1] / plant.half[1] : 0;
      if (plant?.crown) { this.flag[k] |= 8; this.crowns.set([plant.crown[0] * k1, p.y + plant.crown[1] * k1, p.y + plant.crown[2] * k1], k * 3); }
      const pad = leafy ? Math.max(2, this.crowns[k * 3]) : heftOf(p) ? ROAM_M : 0, ex = Math.abs(c) * hx + Math.abs(s) * hz + pad, ez = Math.abs(s) * hx + Math.abs(c) * hz + pad;
      const b = [this.at(x - ex), this.at(z - ez), this.at(x + ex), this.at(z + ez)] as const;
      box.push(...b);
      for (let j = b[1]; j <= b[3]; j++) for (let i = b[0]; i <= b[2]; i++) count[j * N + i]++;
    });
    let t = 0;
    for (let i = 0; i < N * N; i++) { this.start[i] = t; t += count[i]!; }
    this.start[N * N] = t;
    this.items = new Int32Array(t);
    const w = this.start.slice(0, N * N);
    props.forEach((_, k) => {
      for (let j = box[k * 4 + 1]!; j <= box[k * 4 + 3]!; j++) for (let i = box[k * 4]!; i <= box[k * 4 + 2]!; i++) this.items[w[j * N + i]!++] = k;
    });
  }
  move(p: MapProp) {
    reshape(p);
    const k = this.props.indexOf(p), { x, z, hx, hz, y0, y1 } = boundsOf(p, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 });
    this.shapes[k] = shapeOf(p);
    this.d.set([x, z, Math.cos(p.yaw), Math.sin(p.yaw), hx, hz, y0, y1], k * STRIDE);
  }
  private at(v: number) { return Math.min(N - 1, Math.max(0, Math.floor((v + HALF) / CELL))); }
  query(x: number, z: number, r: number, out: MapProp[]) {
    out.length = 0;
    const id = ++this.stamp, d = this.d;
    for (let j = this.at(z - r); j <= this.at(z + r); j++) {
      for (let i = this.at(x - r); i <= this.at(x + r); i++) {
        for (let q = this.start[j * N + i]; q < this.start[j * N + i + 1]; q++) {
          const k = this.items[q], o = k * STRIDE;
          if (this.seen[k] === id) continue;
          this.seen[k] = id;
          const dx = x - d[o], dz = z - d[o + 1], c = d[o + 2], s = d[o + 3];
          const u = Math.max(0, Math.abs(dx * c - dz * s) - d[o + 4]), v = Math.max(0, Math.abs(dx * s + dz * c) - d[o + 5]);
          if (u * u + v * v <= r * r) out.push(this.props[k]);
        }
      }
    }
    return out;
  }
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, dead: ReadonlySet<number>, mode: 0 | 1 | 2 | 3) {
    this.hit = -1;
    this.leaves = false;
    let i = Math.floor((ox + HALF) / CELL), j = Math.floor((oz + HALF) / CELL), leaves = 0, best = max;
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ix = dx !== 0 ? 1 / dx : Infinity, iz = dz !== 0 ? 1 / dz : Infinity;
    let tx = dx !== 0 ? ((i + (dx > 0 ? 1 : 0)) * CELL - HALF - ox) * ix : Infinity, tz = dz !== 0 ? ((j + (dz > 0 ? 1 : 0)) * CELL - HALF - oz) * iz : Infinity;
    const stepX = Math.abs(CELL * ix), stepZ = Math.abs(CELL * iz), id = ++this.stamp, d = this.d, flat = dx * dx + dz * dz;
    for (let t = 0; t < best;) {
      if (i >= 0 && j >= 0 && i < N && j < N) {
        const c0 = j * N + i;
        for (let q = this.start[c0], e = this.start[c0 + 1]; q < e; q++) {
          const k = this.items[q], f = this.flag[k], o = k * STRIDE;
          if (this.seen[k] === id) continue;
          this.seen[k] = id;
          const rx = ox - d[o], rz = oz - d[o + 1];
          if (mode === 2 && f & 4) {
            const near = flat > 0 ? -(rx * dx + rz * dz) / flat : 0;
            if (near < 4 || near > max - 2) continue;
            const px = rx + dx * near, pz = rz + dz * near, y = oy + dy * near, tree = d[o + 7] - d[o + 6] > 5, r = tree ? 2.3 : 1.3;
            if (px * px + pz * pz < r * r && y > d[o + 6] && y < d[o + 7] && !dead.has(this.props[k].id)) {
              leaves += tree ? (y > d[o + 6] + 2.2 ? 1 : 0.6) : 0.9;
              if (leaves >= 2) return near;
            }
            continue;
          }
          if (mode === 3 && f & 8 && this.enters(k, rx, oy, rz, dx, dy, dz, flat) && this.way[0] < best && !dead.has(this.props[k].id)) {
            [best, this.out] = this.way;
            this.hit = k;
            this.leaves = true;
            this.n[0] = (rx + dx * best) / this.crowns[k * 3]; this.n[1] = 0; this.n[2] = (rz + dz * best) / this.crowns[k * 3];
            continue;
          }
          if (mode === 3 ? !(f & 2) : !(f & 1) || (mode > 0 && f & 2)) continue;
          const c = d[o + 2], s = d[o + 3], hx = d[o + 4], hz = d[o + 5];
          const lx = rx * c - rz * s, lz = rx * s + rz * c, vx = dx * c - dz * s, vz = dx * s + dz * c;
          let a = -Infinity, b = Infinity, ax = 0, sg = 0;
          if (Math.abs(vx) < 1e-12) { if (Math.abs(lx) > hx) continue; } else {
            const inv = 1 / vx, p = (-hx - lx) * inv, w = (hx - lx) * inv, lo = p < w ? p : w, hi = p < w ? w : p;
            if (lo > a) { a = lo; ax = 0; sg = vx > 0 ? -1 : 1; }
            if (hi < b) b = hi;
          }
          if (Math.abs(vz) < 1e-12) { if (Math.abs(lz) > hz) continue; } else {
            const inv = 1 / vz, p = (-hz - lz) * inv, w = (hz - lz) * inv, lo = p < w ? p : w, hi = p < w ? w : p;
            if (lo > a) { a = lo; ax = 2; sg = vz > 0 ? -1 : 1; }
            if (hi < b) b = hi;
          }
          const y0 = d[o + 6], y1 = d[o + 7], m = d[o + 8], r = d[o + 9], ly = oy - m * lz - r * lx, vy = dy - m * vz - r * vx;
          if (Math.abs(vy) < 1e-12) { if (ly < y0 || ly > y1) continue; } else {
            const inv = 1 / vy, p = (y0 - ly) * inv, w = (y1 - ly) * inv, lo = p < w ? p : w, hi = p < w ? w : p;
            if (lo > a) { a = lo; ax = 1; sg = vy > 0 ? -1 : 1; }
            if (hi < b) b = hi;
          }
          const shape = this.shapes[k]!;
          if (a > b || b < 0 || a >= best || (a < 0 && !shape) || dead.has(this.props[k].id)) continue;
          if (shape) {
            const w = castShape(shape, ox, oy, oz, dx, dy, dz, best);
            if (w < 0) continue;
            best = w;
            this.hit = k;
            this.leaves = false;
            this.out = met.out;
            this.n[0] = met.nx; this.n[1] = met.ny; this.n[2] = met.nz;
            if (mode === 2) return best;
            continue;
          }
          if (this.holes.size && this.holes.open(this.props[k].id, ox, oy, oz, dx, dy, dz)) continue;
          best = a;
          this.hit = k;
          this.leaves = false;
          this.out = b;
          if (ax === 1) { const q = sg / Math.hypot(1, m, r); this.n[0] = -(m * s + r * c) * q; this.n[1] = q; this.n[2] = (r * s - m * c) * q; } else if (ax === 0) { this.n[0] = sg * c; this.n[1] = 0; this.n[2] = -sg * s; } else { this.n[0] = sg * s; this.n[1] = 0; this.n[2] = sg * c; }
          if (mode === 2) return best;
        }
      }
      if (tx < tz) { t = tx; tx += stepX; i += si; } else { t = tz; tz += stepZ; j += sj; }
      if (t === Infinity) break;
    }
    return this.hit >= 0 ? best : -1;
  }
  private readonly way: [number, number] = [0, 0];
  private enters(k: number, rx: number, oy: number, rz: number, dx: number, dy: number, dz: number, flat: number) {
    const r = this.crowns[k * 3], y0 = this.crowns[k * 3 + 1], y1 = this.crowns[k * 3 + 2], b = rx * dx + rz * dz, c = rx * rx + rz * rz - r * r, q = b * b - flat * c;
    if (q <= 0) return false;
    const w = Math.sqrt(q), up = 1 / (Math.abs(dy) < 1e-12 ? 1e-12 : dy), lo = (y0 - oy) * up, hi = (y1 - oy) * up;
    const from = Math.max((-b - w) / flat, Math.min(lo, hi)), to = Math.min((-b + w) / flat, Math.max(lo, hi));
    this.way[0] = from; this.way[1] = to;
    return from >= 0 && from < to;
  }
  hit = -1;
  leaves = false;
  out = 0;
  normal(): V3 { return [this.n[0], this.n[1], this.n[2]]; }
}
