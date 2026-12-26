import type { V3 } from '../../../core/types/ids.ts';
import { MARKS, type MarkName } from './marks.ts';
import { rgba, type AirMat, type Pen } from './pen.ts';
import type { Surf } from './surfaces.ts';
import { add, cross, dot, sub } from './vec.ts';

export interface Shape { tris: [number, number][][]; color: number; a?: number; }
export interface MarkOpts { at?: [number, number]; turn?: number; lift?: number; }

export function drawMark(pen: Pen, surf: Surf, name: MarkName, h: number, o: MarkOpts = {}) {
  const m = MARKS[name], w = (2 * h * m[2]) / m[3], g = pen.geo('mark'), [x, y] = o.at ?? [0, 0], cs = Math.cos(o.turn ?? 0), sn = Math.sin(o.turn ?? 0);
  const o0 = surf(x, y), hand = dot(cross(sub(surf(x + 0.02, y).p, o0.p), sub(surf(x, y + 0.02).p, o0.p)), o0.n) < 0 === pen.flip ? 1 : -1;
  const nu = Math.max(1, Math.ceil(w / 0.16)), nv = Math.max(1, Math.ceil(h / 0.16)), row: number[][] = [];
  for (let j = 0; j <= nv; j++) row.push(Array.from({ length: nu + 1 }, (_, i) => {
    const fu = i / nu, fv = j / nv, a = (fu - 0.5) * w, b = (fv - 0.5) * h, q = surf(x + hand * (a * cs - b * sn), y + a * sn + b * cs);
    return pen.vert(g, add(q.p, q.n, o.lift ?? 0.003), q.n, [1, 1, 1, 1], m[0] + fu * m[2], m[1] - fv * m[3]);
  }));
  const p = (i: number): V3 => [g.pos[i * 3]!, g.pos[i * 3 + 1]!, g.pos[i * 3 + 2]!], q0 = p(row[0]![0]!), i0 = row[0]![0]! * 3;
  const ccw = dot(cross(sub(p(row[0]![1]!), q0), sub(p(row[1]![0]!), q0)), [g.nor[i0]!, g.nor[i0 + 1]!, g.nor[i0 + 2]!]) > 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = row[j][i], b = row[j][i + 1], d = row[j + 1][i + 1], e = row[j + 1][i];
    if (ccw) g.idx.push(a, b, d, a, d, e); else g.idx.push(a, d, b, a, e, d);
  }
}
export function drawDecal(pen: Pen, surf: Surf, shapes: Shape[], split: number, lift: number, mat: AirMat) {
  const g = pen.geo(mat);
  shapes.forEach((s, layer) => {
    const c = rgba({ mat, color: s.color, a: s.a });
    const h = lift + layer * (mat === 'glow' ? 0.0006 : Math.max(0.002, lift * 0.5));
    const put = (t: [number, number][], n: number): void => {
      if (n > 0) {
        const m = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const [a, b, d] = t as [[number, number], [number, number], [number, number]], ab = m(a, b), bd = m(b, d), da = m(d, a);
        put([a, ab, da], n - 1); put([ab, b, bd], n - 1); put([da, bd, d], n - 1); put([ab, bd, da], n - 1);
        return;
      }
      const q = t.map(([u, v]) => surf(u, v)), ps = q.map((x) => add(x.p, x.n, h));
      const fn = cross(sub(ps[1]!, ps[0]!), sub(ps[2]!, ps[0]!));
      const ids = q.map((x, i) => pen.vert(g, ps[i]!, x.n, c));
      if (dot(fn, q[0]!.n) >= 0) pen.tri(g, ids[0]!, ids[1]!, ids[2]!); else pen.tri(g, ids[0]!, ids[2]!, ids[1]!);
    };
    for (const t of s.tris) put(t as [number, number][], split);
  });
}
