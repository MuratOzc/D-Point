import type { Building } from './structures/index.ts';
import type { MapProp } from './types.ts';
import type { SurfaceKind } from '../core/types/events.ts';
import { clamp, hyp, type Grid, type MapSize, type Pt } from './terrain/grid.ts';
import { boundsOf, edgesOf, railsOf, type Bounds, type Edges } from './props/shape.ts';
import { stout } from './props/yield.ts';
import { KINDS } from './props/kinds.ts';
import { PAVEMENT, ROADS, ROAD_KERB, roadKind } from './design/plan.ts';
import type { Deck } from './design/scatter.ts';

const SUB = 8;
const offs = (sub: number): Float64Array => Float64Array.from({ length: sub * sub }, (_, o) => 0.9 * Math.hypot((o % sub) - (sub - 1) / 2, Math.floor(o / sub) - (sub - 1) / 2));
const BLOCK = 255, UNIT = 20, WEIGHT = 1.25, FLOOR = 9 / UNIT;
const AXIS = 8;
const DIRS = [[1, 0], [0, 1], [1, 1], [-1, 1]] as const;
const NONE: ReadonlySet<number> = new Set();
const CLIMB: Partial<Record<SurfaceKind, number>> = { sand: 0.44, snow: 0.34 };

export interface NavInput {
  size: MapSize; g: Grid; core: Float32Array; roadMap: Uint8Array; water: number; base: SurfaceKind;
  wood(x: number, z: number): number;
  props: readonly MapProp[]; decks: readonly Deck[]; buildings: readonly Building[];
  near(x: number, z: number, r: number, out: MapProp[]): MapProp[];
  height(x: number, z: number, y?: number): number;
}

const WALL: Partial<Record<SurfaceKind, number>> = { sand: 0.55 };
export const WADE = 1.15, PAST_M = 85;
const WIDE = 4, AROUND = 70;
const CLOSE = 2.3;
const WING = 3.4, RAIL = 0.9;
const LEGS = 150;
const LIGHT_T = 17, FIRM = 250;
const FRAIL = { climb: 0.13, wall: 0.3, clear: 1.75, near: 4.5, freeT: 1, pushT: 4.4 };
export function fenced(cost: Uint8Array, { n, cell, half }: Grid, limit: number): Uint8Array {
  const out = (i: number) => Math.abs(i * cell - half) > limit;
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) if (out(i) || out(j)) cost[o] = BLOCK;
  return cost;
}
export class Nav {
  readonly cost: Uint8Array;
  private readonly q: NavInput;
  private readonly frail: boolean;
  private readonly sub: number;
  private readonly off: Float64Array;
  private readonly G: number;
  private readonly step: number;
  private readonly rx: Float32Array;
  private readonly rz: Float32Array;
  private readonly edge: Float32Array;
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly land: Int32Array;
  private main = 0;
  private readonly mark: Uint32Array;
  private readonly heap: Int32Array;
  private readonly key: Float32Array;
  private run = 0;
  constructor(q: NavInput, frail = false, cost?: Uint8Array) {
    this.q = q;
    this.frail = frail;
    const n = q.g.n, sub = (this.sub = frail ? SUB / 2 : SUB), G = (this.G = (n - 1) / sub);
    this.off = offs(sub);
    this.step = sub * q.g.cell;
    this.cost = cost ?? new Uint8Array(n * n);
    this.rx = new Float32Array(G * G);
    this.rz = new Float32Array(G * G);
    this.edge = new Float32Array(G * G * 4);
    this.g = new Float32Array(G * G);
    this.from = new Int32Array(G * G);
    this.land = new Int32Array(G * G);
    this.mark = new Uint32Array(G * G);
    this.heap = new Int32Array(G * G * 6);
    this.key = new Float32Array(G * G * 6);
    if (!cost) this.paint(0, 0, n - 1, n - 1, q.props, q.buildings, NONE);
    this.link(0, 0, G - 1, G - 1);
    this.survey();
  }
  private survey() {
    const { G, land, edge, heap } = this;
    let most = 0;
    for (let s = 0, id = 0; s < G * G; s++) {
      if (land[s]) continue;
      let n = 1, size = 0;
      land[s] = ++id;
      heap[0] = s;
      while (n) {
        const o = heap[--n];
        size++;
        for (let d = 0; d < 8; d++) {
          const [dx, dz] = DIRS[d & 3], q = d < 4 ? o + dx + dz * G : o - dx - dz * G;
          if (q < 0 || q >= G * G || land[q] || edge[d < 4 ? o * 4 + d : q * 4 + d - 4] === Infinity) continue;
          land[q] = id;
          heap[n++] = q;
        }
      }
      if (size > most) { most = size; this.main = id; }
    }
  }
  refresh(x: number, z: number, r: number, destroyed: ReadonlySet<number>) {
    const { g } = this.q, n = g.n, at = (v: number) => (v + g.half) / g.cell, m = r + 6;
    const i0 = clamp(Math.floor(at(x - m)), 0, n - 1), i1 = clamp(Math.ceil(at(x + m)), 0, n - 1), j0 = clamp(Math.floor(at(z - m)), 0, n - 1), j1 = clamp(Math.ceil(at(z + m)), 0, n - 1);
    const reach = m * 1.42 + 12, props = this.q.near(x, z, reach, []), houses = this.q.buildings.filter((b) => Math.hypot(b.x - x, b.z - z) < reach + Math.hypot(b.shape.half[0], b.shape.half[2]));
    this.paint(i0, j0, i1, j1, props, houses, destroyed);
    this.link(Math.floor(i0 / this.sub) - 1, Math.floor(j0 / this.sub) - 1, Math.ceil(i1 / this.sub), Math.ceil(j1 / this.sub));
  }
  private paint(i0: number, j0: number, i1: number, j1: number, props: readonly MapProp[], houses: readonly Building[], dead: ReadonlySet<number>): void {
    const { g, core: h, roadMap: road, size, water, wood, decks } = this.q, { n, cell, half } = g, c = this.cost, climb = CLIMB[this.q.base] ?? 1, wall = WALL[this.q.base] ?? 0.8, limit = Math.min(size.ground + PAST_M, half - 2 * cell - 1), tame = (2 * cell * Math.min(climb, wall) * 0.999) ** 2, e = Math.max(2, 4 / cell), run = 2 * e * cell;
    for (let j = j0; j <= j1; j++) {
      const z = j * cell - half;
      for (let i = i0; i <= i1; i++) {
        const o = j * n + i, x = i * cell - half;
        if (x > limit || x < -limit || z > limit || z < -limit) { c[o] = BLOCK; continue; }
        const y = h[o], sx = h[o + e] - h[o - e], sz = h[o + e * n] - h[o - e * n], slope = Math.sqrt(sx * sx + sz * sz) / run;
        const bx = h[o + 1] - h[o - 1], bz = h[o + n] - h[o - n], bank = bx * bx + bz * bz < tame ? 0 : hyp(bx, bz) / (2 * cell);
        if (y < water - WADE || slope > 0.58 || bank > wall) { c[o] = BLOCK; continue; }
        const beyond = road[o * 4 + 1] / 16 - 4, cls = road[o * 4 + 2];
        let k = UNIT;
        if (cls && beyond < 0.4) k = ROADS[roadKind(cls)!].cost;
        else if (cls & ROAD_KERB && beyond < PAVEMENT) k = 14;
        else k += 14 * wood(x, z) + (Math.max(slope, bank) > climb ? 140 : 0);
        if (this.frail) { if (slope > FRAIL.wall) { c[o] = BLOCK; continue; } k += Math.max(0, slope - FRAIL.climb) * 900; }
        if (slope > 0.25) k += (slope - 0.25) * 130 + Math.max(0, slope - 0.36) * 700;
        if (y < water - 0.15) k += 22;
        c[o] = Math.min(BLOCK - 1, k);
      }
    }
    const put = (x: number, z: number, yaw: number, hx: number, hz: number, m: number, f: (o: number) => void) => this.stamp(x, z, yaw, hx, hz, m, i0, j0, i1, j1, f);
    const over = new Set(decks.filter((d) => !d.under).map((d) => d.prop));
    const b: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 };
    for (const p of props) {
      if (dead.has(p.id) || p.part || over.has(p) || Math.abs(p.x) > half - 30 || Math.abs(p.z) > half - 30) continue;
      const info = KINDS[p.kind];
      if (this.frail) {
        if (p.crushT <= FRAIL.freeT || (p.deck && Number.isFinite(p.crushT))) continue;
        const shut = p.crushT > FRAIL.pushT ? BLOCK : 50 * p.crushT;
        const e = edgesOf(p, p.deck ? this.q.height(p.x, p.z, -Infinity) : p.y);
        for (const f of e) this.fringe(f, shut, i0, j0, i1, j1, shut === BLOCK ? FRAIL.near : FRAIL.clear, FRAIL.clear);
        continue;
      }
      const hard = stout(p), tree = !!info.leafy && p.half[1] > 2.5;
      const k = tree ? 58 : info.leafy ? 25 : p.solid && p.crushT >= LIGHT_T ? FIRM : p.solid ? 64 : 32;
      if (hard && !tree) {
        const shut = p.deck && Number.isFinite(p.crushT) ? LEGS : BLOCK;
        for (const e of edgesOf(p, p.deck ? this.q.height(p.x, p.z, -Infinity) : p.y)) this.fringe(e, shut, i0, j0, i1, j1);
        continue;
      }
      if (p.deck) continue;
      boundsOf(p, b);
      put(b.x, b.z, p.yaw, b.hx, b.hz, tree ? (p.crushT > 15 && wood(p.x, p.z) < 0.3 ? 2.6 : 1.3) : k === FIRM ? 2 : 1.2, (o) => { if (c[o] < k) c[o] = k; });
    }
    for (const b of houses) {
      const low: MapProp[] = [];
      let gone = 0;
      for (let k = 0; k < b.count; k++) {
        const p = this.q.props[b.first + k];
        if (p.y > b.y + 1.8 || !p.solid) continue;
        if (dead.has(p.id)) gone++; else low.push(p);
      }
      if (!b.shape.open && gone < 0.5 * (low.length + gone)) put(b.x, b.z, b.yaw, b.shape.half[0], b.shape.half[2], 2, (o) => { c[o] = BLOCK; });
      else for (const p of low) put(p.x, p.z, p.yaw, p.half[0], p.half[2], 1.6, (o) => { c[o] = BLOCK; });
    }
    const gap = new Map<number, number>();
    for (const d of decks) if (!d.under && dead.has(d.prop.id)) put(d.x, d.z, d.yaw, d.length / 2, d.width / 2 + 1, 0, (o) => gap.set(o, c[o]));
    for (const d of decks) {
      if (d.under || dead.has(d.prop.id)) continue;
      put(d.x, d.z, d.yaw, d.length / 2 + WING + CLOSE, d.width / 2 + 5, 0, (o) => { c[o] = BLOCK; });
    }
    for (const [past, side, k] of [[WING + 5, 0, LEGS], [WING + 5, CLOSE, 11], [9, 0, AXIS]] as const) for (const d of decks) if (!d.under && !dead.has(d.prop.id)) put(d.x, d.z, d.yaw, d.length / 2 + past, k === AXIS ? 1.1 : Math.max(1.1, d.width / 2 - RAIL - side), 0, (o) => { c[o] = k; });
    if (this.frail) for (const d of decks) if (!d.under && !dead.has(d.prop.id)) for (const { e } of railsOf(d.prop)) this.fringe(e, BLOCK, i0, j0, i1, j1, FRAIL.clear + 0.8, FRAIL.clear);
    if (!gap.size) return;
    for (const [o, k] of gap) c[o] = k;
    for (const d of decks) if (!d.under && !dead.has(d.prop.id)) put(d.x, d.z, d.yaw, d.length / 2 + 4, d.width / 2 + 1, 0, (o) => { if (gap.has(o)) c[o] = BLOCK; });
  }
  private fringe(e: Edges, shut: number, a0: number, b0: number, a1: number, b1: number, wide = WIDE, close = CLOSE) {
    const { n, cell, half } = this.q.g, c = this.cost;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < e.length; i += 3) { const k = (i + 3) % e.length, w = e[i] * e[k + 1] - e[k] * e[i + 1]; if (Math.abs(w) < 1e-6) continue; const x = (e[i + 2] * e[k + 1] - e[k + 2] * e[i + 1]) / w, z = (e[i] * e[k + 2] - e[k] * e[i + 2]) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const i0 = Math.max(a0, Math.ceil((x0 - wide + half) / cell)), i1 = Math.min(a1, Math.floor((x1 + wide + half) / cell)), j0 = Math.max(b0, Math.ceil((z0 - wide + half) / cell)), j1 = Math.min(b1, Math.floor((z1 + wide + half) / cell));
    const l = Math.ceil((x0 - close + half) / cell), r = Math.floor((x1 + close + half) / cell), t = Math.ceil((z0 - close + half) / cell), b = Math.floor((z1 + close + half) / cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const o = j * n + i, had = c[o];
      if (had >= shut) continue;
      const x = i * cell - half, z = j * cell - half;
      let d = -Infinity;
      for (let k = 0; k < e.length && d <= wide; k += 3) d = Math.max(d, e[k] * x + e[k + 1] * z - e[k + 2]);
      if (d > wide) continue;
      const to = d <= close && i >= l && i <= r && j >= t && j <= b ? shut : AROUND;
      if (had < to) c[o] = to;
    }
  }
  private stamp(x: number, z: number, yaw: number, hx: number, hz: number, m: number, a0: number, b0: number, a1: number, b1: number, f: (o: number) => void) {
    const { n, cell, half } = this.q.g, R = Math.hypot(hx, hz) + m, c = Math.cos(yaw), s = Math.sin(yaw);
    const i0 = Math.max(a0, Math.ceil((x - R + half) / cell)), i1 = Math.min(a1, Math.floor((x + R + half) / cell)), j0 = Math.max(b0, Math.ceil((z - R + half) / cell)), j1 = Math.min(b1, Math.floor((z + R + half) / cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = i * cell - half - x, dz = j * cell - half - z;
        if (Math.abs(dx * c - dz * s) <= hx + m && Math.abs(dx * s + dz * c) <= hz + m) f(j * n + i);
      }
    }
  }
  private at(x: number, z: number) {
    const { n, cell, half } = this.q.g, i = Math.round((x + half) / cell), j = Math.round((z + half) / cell);
    return i < 0 || j < 0 || i >= n || j >= n ? BLOCK : this.cost[j * n + i];
  }
  line(ax: number, az: number, bx: number, bz: number) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / (0.95 * this.q.g.cell)));
    let s = 0;
    for (let k = 0; k <= n; k++) {
      const c = this.at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      if (c === BLOCK) return Infinity;
      s += c;
    }
    return ((s / (n + 1)) * l) / UNIT;
  }
  private link(a0: number, b0: number, a1: number, b1: number) {
    const { G, sub, off } = this, { n, cell, half } = this.q.g, i0 = Math.max(0, a0), j0 = Math.max(0, b0), i1 = Math.min(G - 1, a1), j1 = Math.min(G - 1, b1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        let best = Infinity, bx = 0, bz = 0;
        for (let q = 0; q < sub; q++) {
          for (let p = 0; p < sub; p++) {
            const ci = i * sub + p, cj = j * sub + q, k = this.cost[cj * n + ci];
            if (k === BLOCK) continue;
            const e = (k === AXIS ? -BLOCK : k) + off[q * sub + p];
            if (e < best) { best = e; bx = ci; bz = cj; }
          }
        }
        const o = j * G + i;
        this.rx[o] = best === Infinity ? NaN : bx * cell - half;
        this.rz[o] = bz * cell - half;
      }
    }
    for (let j = Math.max(0, j0 - 1); j <= j1; j++) {
      for (let i = Math.max(0, i0 - 1); i <= Math.min(G - 1, i1 + 1); i++) {
        const o = j * G + i;
        for (let d = 0; d < 4; d++) {
          const a = i + DIRS[d][0], b = j + DIRS[d][1], q = b * G + a;
          this.edge[o * 4 + d] = a < 0 || a >= G || b >= G || Number.isNaN(this.rx[o]) || Number.isNaN(this.rx[q]) ? Infinity : this.line(this.rx[o], this.rz[o], this.rx[q], this.rz[q]);
        }
      }
    }
  }
  private climbs(x: number, z: number, y: number, tx: number, tz: number) {
    const l = Math.hypot(tx - x, tz - z), n = Math.max(1, Math.ceil(l / 2)), rise = (0.62 * l) / n + 0.3;
    let at = y;
    for (let k = 1; k <= n; k++) {
      const h = this.q.height(x + ((tx - x) * k) / n, z + ((tz - z) * k) / n, at);
      if (Math.abs(h - at) > rise) return false;
      at = h;
    }
    return this.q.height(tx, tz) - at < 0.5;
  }
  private nearest(x: number, z: number, y?: number, main = false) {
    const { G, step } = this, half = this.q.g.half, i = clamp(Math.floor((x + half) / step), 0, G - 1), j = clamp(Math.floor((z + half) / step), 0, G - 1);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 224 / step; r++) {
      for (let b = j - r; b <= j + r; b++) {
        for (let a = i - r; a <= i + r; a++) {
          if (a < 0 || b < 0 || a >= G || b >= G || Math.max(Math.abs(a - i), Math.abs(b - j)) !== r) continue;
          const o = b * G + a;
          if (Number.isNaN(this.rx[o]) || !this.linked(o) || main && this.land[o] !== this.main) continue;
          const d = Math.hypot(this.rx[o] - x, this.rz[o] - z) * (y !== undefined && !this.climbs(x, z, y, this.rx[o], this.rz[o]) ? 1000 : this.line(x, z, this.rx[o], this.rz[o]) < Infinity ? 1 : 3);
          if (d < bd) { bd = d; best = o; }
        }
      }
      if (best >= 0 && (bd < (r + 0.5) * step * 1.5 || r * step > 90)) break;
    }
    return best;
  }
  private linked(o: number) {
    const e = this.edge, G = this.G;
    return e[o * 4] < Infinity || e[o * 4 + 1] < Infinity || (o > 0 && e[(o - 1) * 4] < Infinity) || (o >= G && e[(o - G) * 4 + 1] < Infinity);
  }
  path(fx: number, fz: number, tx: number, tz: number, fy?: number) {
    let start = this.nearest(fx, fz, fy), goal = this.nearest(tx, tz);
    const apart = start >= 0 && goal >= 0 && this.land[start] !== this.land[goal];
    if (apart) { start = this.nearest(fx, fz, fy, true); goal = this.nearest(tx, tz, undefined, true); }
    const end = (apart || this.at(tx, tz) === BLOCK) && goal >= 0 ? { x: this.rx[goal], z: this.rz[goal] } : { x: tx, z: tz };
    if (start < 0 || goal < 0 || Math.hypot(tx - fx, tz - fz) < 40 && this.line(fx, fz, end.x, end.z) < Infinity) return [end];
    const { rx, rz, g, from, mark, heap, key, edge, G } = this, id = ++this.run, gx = rx[goal], gz = rz[goal];
    const DONE = 0x80000000;
    let n = 0, best = start, bestH = Infinity;
    const push = (o: number, k: number) => {
      let i = n++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (key[p] <= k) break;
        key[i] = key[p];
        heap[i] = heap[p];
        i = p;
      }
      key[i] = k;
      heap[i] = o;
    };
    const pop = () => {
      const top = heap[0], k = key[--n], o = heap[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && key[c + 1] < key[c]) c++;
        if (key[c] >= k) break;
        key[i] = key[c];
        heap[i] = heap[c];
        i = c;
      }
      key[i] = k;
      heap[i] = o;
      return top;
    };
    g[start] = 0;
    from[start] = -1;
    mark[start] = id;
    push(start, 0);
    const cap = heap.length - 10;
    while (n > 0) {
      const o = pop();
      if (mark[o] === ((id | DONE) >>> 0)) continue;
      mark[o] = (id | DONE) >>> 0;
      if (o === goal) { best = goal; break; }
      const i = o % G;
      for (let d = 0; d < 8; d++) {
        let q: number, w: number;
        if (d < 4) {
          q = o + DIRS[d][0] + DIRS[d][1] * G;
          w = edge[o * 4 + d];
        } else {
          q = o - DIRS[d - 4][0] - DIRS[d - 4][1] * G;
          if (q < 0 || Math.abs((q % G) - i) > 1) continue;
          w = edge[q * 4 + d - 4];
        }
        if (w === Infinity || mark[q] === ((id | DONE) >>> 0)) continue;
        const c = g[o] + w;
        if (mark[q] === id && c >= g[q]) continue;
        mark[q] = id;
        g[q] = c;
        from[q] = o;
        const hh = Math.hypot(rx[q] - gx, rz[q] - gz);
        if (hh < bestH) { bestH = hh; best = q; }
        if (n < cap) push(q, c + hh * FLOOR * WEIGHT);
      }
    }
    const raw: Pt[] = [];
    for (let o = best; o >= 0; o = from[o]) raw.push({ x: rx[o], z: rz[o] });
    raw.push({ x: fx, z: fz });
    raw.reverse();
    if (best === goal) raw.push(end);
    return this.pull(raw, fy);
  }
  private pull(p: Pt[], y?: number) {
    const out: Pt[] = [], acc = [0];
    for (let i = 1; i < p.length; i++) {
      const c = this.line(p[i - 1].x, p[i - 1].z, p[i].x, p[i].z);
      acc.push(acc[i - 1] + (c === Infinity ? 1.5 * Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) : c));
    }
    let i = 0;
    while (i < p.length - 1) {
      let k = i + 1;
      for (let t = Math.min(p.length - 1, i + 14); t > i + 1; t--) {
        if (this.line(p[i].x, p[i].z, p[t].x, p[t].z) <= (acc[t] - acc[i]) * 1.04 + 0.4 && (i || y === undefined || this.climbs(p[0].x, p[0].z, y, p[t].x, p[t].z))) { k = t; break; }
      }
      out.push(p[k]);
      i = k;
    }
    return out;
  }
}
