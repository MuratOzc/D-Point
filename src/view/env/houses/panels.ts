import { clamp } from '../../../core/math.ts';
import type { BuildingShape, Cell, Opening, Wall } from '../../../world/structures/types.ts';
import { LOST, NONE } from './shell.ts';
import { gap, mix, type P2 } from './torn.ts';

export interface Panel { id: number; cell: Cell; wall: number; q: P2[]; holes: readonly number[]; }
export interface Seg { a: P2; b: P2; nbr: number; }

export class Panels {
  readonly of: Panel[][];
  readonly run: number[] = [];
  private readonly shape: BuildingShape;
  private readonly joint: number[][];
  constructor(shape: BuildingShape, cells: readonly { id: number; cell: Cell }[]) {
    this.shape = shape;
    this.of = shape.walls.map(() => []);
    let u = shape.seed % 7;
    for (const w of shape.walls) { this.run.push(u); u += w.length; }
    const tip = (w: Wall, e: number): P2 => [w.o[0] + w.u[0] * w.length * e, w.o[1] + w.u[1] * w.length * e];
    this.joint = shape.walls.map((w, i) => [0, 1].map((e) => shape.walls.findIndex((v, j) => j !== i && !v.inner && !w.inner && v.levels[0] === w.levels[0] && [0, 1].some((f) => gap(tip(w, e), tip(v, f)) < 0.1))));
    for (const { id, cell } of cells) if (cell.form.t === 'panel') {
      const w = shape.walls[cell.form.wall]!, c = cell.form.quad, cut = w.bend ? 0 : w.trim, x = (s: number) => clamp(s, cut, w.length - cut);
      this.of[cell.form.wall].push({ id, cell, wall: cell.form.wall, holes: cell.form.holes, q: [[x(c[0]), c[1]], [x(c[2]), c[3]], [x(c[4]), c[5]], [x(c[6]), c[7]]] });
    }
  }
  panelAt(wi: number, s: number, y: number) {
    for (const p of this.of[wi]) if (p.id !== LOST && s > Math.min(p.q[0][0], p.q[3][0]) - 0.01 && s < Math.max(p.q[1][0], p.q[2][0]) + 0.01 && y > p.q[0][1] - 0.01 && y < p.q[2][1] + 0.01) return p.id;
    return LOST;
  }
  /** An opening that has lost part of the wall around it. */
  gone(wi: number, h: Opening) {
    return this.of[wi].some(({ id, holes, q }) => id === LOST && !holes.length && Math.min(q[0][0], q[3][0]) < h.s1 - 0.05 && Math.max(q[1][0], q[2][0]) > h.s0 + 0.05 && q[0][1] < h.y1 + 0.05 && q[2][1] > h.y0 - 0.05);
  }
  private piece(wi: number, s: number, y: number) { return this.of[wi]?.find(({ q }) => s > Math.min(q[0][0], q[3][0]) - 0.01 && s < Math.max(q[1][0], q[2][0]) + 0.01 && y > q[0][1] - 0.01 && y < q[2][1] + 0.01)?.id ?? NONE; }
  beside(wi: number, s: number, y: number, dir: -1 | 1): number {
    const w = this.shape.walls[wi], end = dir < 0 ? s < w.trim + 0.05 : s > w.length - w.trim - 0.05;
    if (!end) return this.piece(wi, s + dir * 0.1, y);
    const j = this.joint[wi][dir < 0 ? 0 : 1], v = this.shape.walls[j];
    if (!v) return NONE;
    const tip: P2 = [w.o[0] + (dir > 0 ? w.u[0] * w.length : 0), w.o[1] + (dir > 0 ? w.u[1] * w.length : 0)], near = gap(tip, v.o) < 0.1;
    return this.piece(j, near ? v.trim + 0.1 : v.length - v.trim - 0.1, y);
  }
  open(...at: Parameters<Panels['beside']>) { const n = this.beside(...at); return n === NONE || n === LOST; }
  segments(p: Panel, a: P2, b: P2): Seg[] {
    const len = gap(a, b), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, hit: [number, number, number][] = [];
    for (const o of this.of[p.wall]) {
      if (o === p) continue;
      for (let i = 0; i < 4; i++) {
        const c = o.q[i], d = o.q[(i + 1) % 4], off = (q: P2) => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux);
        if (off(c) > 0.02 || off(d) > 0.02 || gap(c, d) < 0.02) continue;
        const t0 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t1 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy, lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(len, Math.max(t0, t1));
        if (t0 > t1 && hi - lo > 0.03) hit.push([lo, hi, o.id]);
      }
    }
    hit.sort((x, y) => x[0] - y[0]);
    const out: Seg[] = [], push = (t0: number, t1: number, nbr: number) => { if (t1 - t0 > 1e-3) out.push({ a: mix(a, b, t0 / len), b: mix(a, b, t1 / len), nbr }); };
    let t = 0;
    for (const [lo, hi, id] of hit) { push(t, lo, lo - t > 0.03 ? NONE : id); push(lo, hi, id); t = hi; }
    push(t, len, len - t > 0.03 || !hit.length ? NONE : hit[hit.length - 1]![2]);
    return out;
  }
  width(p: Panel, id: number, g: Seg): number {
    const m = mix(g.a, g.b, 0.5), o = id === LOST ? this.of[p.wall].find((x) => x.id === LOST && x.q.some((c, i) => { const d = x.q[(i + 1) % 4]; return Math.abs((d[0] - c[0]) * (m[1] - c[1]) - (d[1] - c[1]) * (m[0] - c[0])) < 0.02 * Math.max(gap(c, d), 0.01) && gap(c, m) <= gap(c, d) + 0.02; })) : this.of[p.wall].find((x) => x.id === id);
    return o ? Math.min(Math.max(...o.q.map((c) => c[0])) - Math.min(...o.q.map((c) => c[0])), Math.max(...o.q.map((c) => c[1])) - Math.min(...o.q.map((c) => c[1]))) : 1;
  }
}
