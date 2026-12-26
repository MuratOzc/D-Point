import { Vector3 } from 'three';
import { clamp, wrapPi } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';

export interface Pt { x: number; z: number; }
interface Stop extends Pt { hidden: number; }
interface Node extends Stop { links: Link[]; }
interface Link { a: number; b: number; m: number; cost: number; road: number; pts: Pt[]; }
export interface Way {
  pts: Stop[];
  m: number;
  cost: number;
  road: number;
  hidden: number;
  main: boolean;
  door: number;
  wide: number;
}

const a = new Vector3(), b = new Vector3();
const OFF_ROAD = 1.25, CLIMB = 4, WET = 1.2, DETOUR = 2.1, MOST = 5, APART = 0.4;
const BEND_M = 22;
const gap = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.z - q.z);
const away = (p: Pt, list: readonly Pt[]) => list.reduce((d, q) => Math.min(d, gap(p, q)), Infinity);

export class Ways {
  readonly nodes: Node[] = [];
  readonly step: number;
  ready = false;
  private readonly side: number;
  private readonly from: number;
  private readonly at = new Map<number, number>();
  private readonly kept = new Map<string, readonly Way[]>();
  private readonly map: BattleMap;
  private readonly work: Generator<void>;

  constructor(map: BattleMap) {
    this.map = map;
    this.step = clamp(map.groundHalf / 13, 78, 135);
    this.side = Math.floor((map.groundHalf * 1.84) / this.step) + 1;
    this.from = -((this.side - 1) * this.step) / 2;
    this.work = this.survey();
  }
  grow(steps: number) {
    for (let i = 0; i < steps && !this.ready; i++) if (this.work.next().done) this.ready = true;
  }

  private *survey(): Generator<void> {
    const { side, step, map, nodes } = this;
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const p = this.settle(this.from + i * step, this.from + j * step);
      if (!p) continue;
      this.at.set(j * side + i, nodes.length);
      nodes.push({ ...p, hidden: this.hidden(p), links: [] });
      if (nodes.length % 4 === 0) yield;
    }
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const from = this.at.get(j * side + i);
      if (from === undefined) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const to = i + di < 0 || i + di >= side ? undefined : this.at.get((j + dj) * side + i + di);
        if (to === undefined) continue;
        const p = nodes[from], q = nodes[to], pts = [p, ...map.findPath(p.x, p.z, q.x, q.z)], l = this.measure(pts, from, to);
        if (gap(pts.at(-1)!, q) < 20 && l.m < gap(p, q) * DETOUR) { p.links.push(l); q.links.push(l); }
        yield;
      }
    }
  }
  private settle(x: number, z: number): Pt | null {
    const { map, step } = this;
    let best: Pt | null = null, top = 0.5;
    for (let k = 0; k < 13; k++) {
      const r = k ? step * (k < 7 ? 0.17 : 0.34) : 0, t = k * 2.4, px = x + Math.sin(t) * r, pz = z + Math.cos(t) * r;
      if (Math.max(Math.abs(px), Math.abs(pz)) > map.groundHalf * 0.95 || !map.open(px, pz, px + 5, pz + 5)) continue;
      const s = (map.surface(px, pz) === 'road' ? 2.2 : 1.2) - r / step - (map.height(px, pz) < map.waterLevel + 0.2 ? WET : 0);
      if (s > top) { top = s; best = { x: px, z: pz }; }
    }
    return best;
  }
  private hidden(p: Pt): number {
    let seen = 0;
    a.set(p.x, this.map.height(p.x, p.z) + 2.2, p.z);
    for (const z of this.map.zones) if (gap(p, z) < 1500 && this.map.visible(b.set(z.x, this.map.height(z.x, z.z) + 3, z.z), a, NONE)) seen++;
    return 1 / (1 + seen);
  }
  private measure(pts: Pt[], from: number, to: number): Link {
    let m = 0, road = 0, cost = 0, y = this.map.height(pts[0].x, pts[0].z);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], l = gap(p, q), n = Math.max(1, Math.round(l / 25));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, paved = this.map.surface(x, z) === 'road', h = this.map.height(x, z);
        m += l / n;
        if (paved) road += l / n;
        cost += (l / n) * (paved ? 1 : OFF_ROAD) * (h < this.map.waterLevel ? 2 : 1) + Math.abs(h - y) * CLIMB;
        y = h;
      }
    }
    return { a: from, b: to, m, cost, road, pts };
  }

  private around(p: Pt) {
    const { side, step, from } = this, i = Math.round((p.x - from) / step), j = Math.round((p.z - from) / step), out: number[] = [];
    for (let r = 1; r < 4 && !out.length; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const n = i + di < 0 || i + di >= side ? undefined : this.at.get((j + dj) * side + i + di);
      if (n !== undefined && this.nodes[n].links.length) out.push(n);
    }
    return out;
  }
  between(from: Pt, to: Pt) {
    if (!this.ready || gap(from, to) < this.step * 2) return [];
    const key = `${Math.round(from.x / this.step)},${Math.round(from.z / this.step)},${Math.round(to.x / this.step)},${Math.round(to.z / this.step)}`;
    let list = this.kept.get(key);
    if (!list) this.kept.set(key, (list = this.differ(from, to)));
    return list;
  }
  private differ(from: Pt, to: Pt): Way[] {
    const far = gap(from, to), apart = clamp(far * 0.17, 90, 230), out: Way[] = [this.main(from, to)], starts = this.around(from), ends = new Set(this.around(to)), dear = new Float64Array(this.nodes.length).fill(1);
    const shun = (w: Way) => {
      const core = w.pts.filter((p) => gap(p, from) > apart * 1.2 && gap(p, to) > apart * 1.2);
      this.nodes.forEach((n, i) => { const d = away(n, core); if (d < apart) dear[i] = Math.min(6, dear[i] + 0.55 * (1 - (0.6 * d) / apart)); });
    };
    shun(out[0]);
    const own = (w: Way, o: Way) => w.pts.slice(1, -1).filter((p) => away(p, o.pts) > this.step * 0.75).length / Math.max(1, w.pts.length - 2), differs = (w: Way, by: number) => out.every((o) => Math.min(own(w, o), own(o, w)) > by);
    for (let round = 0; round < MOST * 3 && out.length < MOST; round++) {
      const path = this.search(starts, ends, from, to, dear);
      if (!path) break;
      const way = this.trace(path, from, to);
      if (Math.min(way.cost / out[0].cost, way.m / out[0].m) < DETOUR && differs(way, APART)) out.push(way);
      shun(way);
    }
    const back = Math.atan2(from.x - to.x, from.z - to.z), r = clamp(far * 0.32, 160, 360);
    for (const side of [1, -1]) {
      const at = { x: to.x + Math.sin(back + side * 2.25) * r, z: to.z + Math.cos(back + side * 2.25) * r }, door = this.around(at).sort((p, q) => gap(this.nodes[p], at) - gap(this.nodes[q], at))[0];
      if (door === undefined || gap(this.nodes[door], at) > this.step) continue;
      const near = Float64Array.from(this.nodes, (n) => (gap(n, to) < r * 0.85 ? 5 : 1)), one = this.search(starts, new Set([door]), from, this.nodes[door], near), two = this.search([door], ends, this.nodes[door], to, dear.fill(1));
      if (!one || !two) continue;
      const way = { ...this.trace([...one, ...two.slice(1)], from, to), door: one.length - 1 };
      if (Math.min(way.cost / out[0].cost, way.m / out[0].m) < DETOUR && differs(way, 0.25)) out.push(way);
    }
    return out;
  }
  private search(starts: readonly number[], ends: ReadonlySet<number>, from: Pt, to: Pt, dear: ArrayLike<number>) {
    const { nodes } = this, cost = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length), open: number[] = [];
    for (const s of starts) { cost[s] = gap(from, nodes[s]) * OFF_ROAD; open.push(s); }
    let end = -1, best = Infinity;
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]!]! < cost[open[k]!]!) k = i;
      const n = open[k]!;
      open[k] = open[open.length - 1]!;
      open.pop();
      if (cost[n]! >= best) break;
      if (done[n]) continue;
      done[n] = 1;
      if (ends.has(n)) { const c = cost[n]! + gap(nodes[n]!, to) * OFF_ROAD; if (c < best) { best = c; end = n; } }
      for (const l of nodes[n]!.links) {
        const q = l.a === n ? l.b : l.a, c = cost[n]! + (l.cost * (dear[n]! + dear[q]!)) / 2;
        if (c >= cost[q]!) continue;
        cost[q] = c;
        prev[q] = n;
        open.push(q);
      }
    }
    if (end < 0) return null;
    const path = [end];
    while (prev[path[0]] >= 0) path.unshift(prev[path[0]]);
    return path;
  }
  private trace(path: readonly number[], from: Pt, to: Pt): Way {
    const { nodes } = this, first = nodes[path[0]], last = nodes[path.at(-1)!], lx = to.x - from.x, lz = to.z - from.z, far = Math.hypot(lx, lz) || 1;
    let m = gap(from, first) + gap(last, to), cost = m * OFF_ROAD, road = 0, hidden = 0, wide = 0;
    path.forEach((n, i) => {
      const p = nodes[n], off = ((p.x - from.x) * lz - (p.z - from.z) * lx) / far / far, l = i ? p.links.find((e) => e.a === path[i - 1] || e.b === path[i - 1])! : null;
      hidden += p.hidden / path.length;
      if (Math.abs(off) > Math.abs(wide)) wide = off;
      if (l) { m += l.m; cost += l.cost; road += l.road; }
    });
    const pts = path.map((n) => ({ x: nodes[n].x, z: nodes[n].z, hidden: nodes[n].hidden }));
    return { pts, m, cost: cost + bends([from, ...pts, to]), road: road / m, hidden, wide, main: false, door: -1 };
  }
  private main(from: Pt, to: Pt): Way {
    const line = [from, ...this.map.findPath(from.x, from.z, to.x, to.z)], { m, cost, road } = this.measure(line, 0, 0), pts: Stop[] = [], far = gap(from, to) || 1;
    let left = this.step, hidden = 0, wide = 0;
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1], q = line[i], l = gap(p, q);
      for (; left < l; left += this.step) {
        const at = { x: p.x + ((q.x - p.x) * left) / l, z: p.z + ((q.z - p.z) * left) / l }, off = ((at.x - from.x) * (to.z - from.z) - (at.z - from.z) * (to.x - from.x)) / far / far;
        if (gap(at, to) < this.step / 2) continue;
        const cover = this.hidden(at);
        pts.push({ ...at, hidden: cover });
        hidden += cover;
        if (Math.abs(off) > Math.abs(wide)) wide = off;
      }
      left -= l;
    }
    return { pts, m, cost: cost + bends([from, ...pts, to]), road: road / m, hidden: hidden / Math.max(1, pts.length), wide, main: true, door: -1 };
  }
}
const bends = (l: readonly Pt[]) => l.slice(2).reduce((s, p, i) => s + BEND_M * Math.abs(wrapPi(Math.atan2(p.x - l[i + 1].x, p.z - l[i + 1].z) - Math.atan2(l[i + 1].x - l[i].x, l[i + 1].z - l[i].z))), 0);
const NONE: ReadonlySet<number> = new Set();
