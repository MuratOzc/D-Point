import type { BuildingShape, Cell } from '../../../world/structures/types.ts';
import type { Panels } from './panels.ts';
import { LOST } from './shell.ts';
import { dice, gap, mix, type P2 } from './torn.ts';

type Plate = Extract<Cell['form'], { t: 'floor' }>;
export interface Lip { nbr: number; rim: P2[]; line: P2[]; }
const DEEP = 0.42;

/** Where a floor breaks off once the outer wall beside it has gone. */
export class Ledge {
  private readonly shape: BuildingShape;
  private readonly panels: Panels;
  constructor(shape: BuildingShape, panels: Panels) { this.shape = shape; this.panels = panels; }
  wall(f: Plate, a: P2, b: P2): number {
    const m = mix(a, b, 0.5), len = gap(a, b);
    if (len < 0.8 || Math.min(f.x1 - f.x0, f.z1 - f.z0) < 1.4) return -1;
    return this.shape.walls.findIndex((w) => {
      const x = m[0] - w.o[0], z = m[1] - w.o[1], s = x * w.u[0] + z * w.u[1];
      return !w.inner && !w.bend && w.wing === f.wing && Math.abs((b[0] - a[0]) * w.n[0] + (b[1] - a[1]) * w.n[1]) < 0.02 * len && Math.abs(x * w.n[0] + z * w.n[1]) < w.thick + 0.12 && s > 0 && s < w.length;
    });
  }
  corner(c: P2, y: number, ins: readonly P2[]): P2 {
    let out = c;
    for (const n of ins) { const d = this.depth(c, y, n); out = [out[0] + n[0] * d, out[1] + n[1] * d]; }
    return out;
  }
  private depth(c: P2, y: number, n: P2) { return DEEP * (0.25 + 0.7 * dice(c[0], c[1], y, n[0], n[1])()); }
  lips(f: Plate, wall: number, a: P2, b: P2, a1: P2, b1: P2, n: P2, boards: 'ends' | 'sides' | null, step: number): Lip[] {
    const w = this.shape.walls[wall], len = gap(a, b), along = (p: P2) => (p[0] - w.o[0]) * w.u[0] + (p[1] - w.o[1]) * w.u[1], sa = along(a), dir = along(b) > sa ? 1 : -1;
    const at = (h: number) => this.panels.of[wall].flatMap(({ id, q }) => {
      const xs = q.map((c) => (c[0] - sa) * dir), ys = q.map((c) => c[1]), lo = Math.max(0, Math.min(...xs)), hi = Math.min(len, Math.max(...xs));
      return h > Math.min(...ys) && h < Math.max(...ys) && hi - lo > 0.05 ? [{ lo, hi, id }] : [];
    }).sort((p, q) => p.lo - q.lo);
    const above = at(f.y + 0.2), hits = above.length ? above : at(f.y - 0.5), cuts = hits.length ? hits : [{ lo: 0, hi: len, id: LOST }], out: Lip[] = [];
    cuts.forEach(({ id }, i) => {
      const t0 = i ? cuts[i].lo : 0, t1 = i < cuts.length - 1 ? cuts[i + 1].lo : len, p = mix(a, b, t0 / len), q = mix(a, b, t1 / len), rnd = dice(p[0], p[1], f.y, q[0], q[1]);
      const rim = [p], line = [i ? this.corner(p, f.y, [n]) : a1], put = (t: number, d: number) => { const e = mix(a, b, t / len); rim.push(e); line.push([e[0] + n[0] * d, e[1] + n[1] * d]); };
      const from = t0 + (i ? 0 : Math.abs((a1[0] - a[0]) * n[1] - (a1[1] - a[1]) * n[0])), to = t1 - (i < cuts.length - 1 ? 0 : Math.abs((b1[0] - b[0]) * n[1] - (b1[1] - b[1]) * n[0])), unit = (boards === 'sides' ? 0.7 : boards ? 0.17 : 0.24) * step, count = Math.max(1, Math.round((to - from) / unit));
      let slow = rnd();
      for (let j = 0; j < count; j++) {
        const s0 = from + ((to - from) * j) / count, s1 = from + ((to - from) * (j + 1)) / count;
        slow = slow * 0.65 + rnd() * 0.35;
        const d = DEEP * (0.08 + 0.92 * Math.min(1, Math.max(0, boards === 'sides' ? Math.round(rnd() * 2) / 2 : slow + (rnd() - 0.5) * 0.7)));
        if (boards) { put(s0 + 0.004, d); put(s1 - 0.004, d + (boards === 'ends' ? (rnd() - 0.5) * 0.06 : 0)); } else if (j) put(s0, d);
      }
      rim.push(q); line.push(i < cuts.length - 1 ? this.corner(q, f.y, [n]) : b1);
      out.push({ nbr: id, rim, line });
    });
    return out;
  }
}
