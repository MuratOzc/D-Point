import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, polyNormal } from '../../../../content/blueprint.ts';
import { shift } from '../../../../content/modern/build.ts';
import type { CastPlan } from '../../../../content/modern/russia/t72.ts';
import type { Detailer } from '../detail.ts';
import { mid3 } from '../soup.ts';

const near = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
export const seamOf = (a: readonly V3[], b: readonly V3[]): number => a.findIndex((v, i) => [v, a[(i + 1) % a.length]].every((p) => b.some((w) => near(p, w))));
export const quadOf = (a: readonly V3[], b: readonly V3[]): V3[] => { const k = a.findIndex((v) => !b.some((w) => near(v, w))), far = b.find((v) => !a.some((w) => near(v, w)))!; return [a[k], a[(k + 1) % 3], far, a[(k + 2) % 3]]; };

export function drawWedges(d: Detailer, of: ReadonlyMap<string, ArmorPlate>, s: 'l' | 'r', n: number, ends = false): void {
  for (const row of ['up', 'low']) for (let i = 0; i < n; i++) {
    const a = of.get(`era_${row}_${i}a_${s}`)!, b = of.get(`era_${row}_${i}b_${s}`)!, q = quadOf(a.verts, b.verts);
    for (const [p, o] of [[a, b], [b, a]] as const) d.era(p.id, () => {
      d.panel('paint', shift(p.verts, -0.045), 0.045, { inset: 0.005, ch: 0.012, seam: seamOf(p.verts, o.verts) });
      for (const v of p === a ? [q[0], q[1]] : [q[2], q[3]]) d.stand(mid3(v, centroid(q), 0.2), polyNormal(p.verts), () => { d.nut([0, 0, 0], 0.016); });
    });
    if (ends) {
      const twin = row === 'up' ? 'low' : 'up', other = quadOf(of.get(`era_${twin}_${i}a_${s}`)!.verts, of.get(`era_${twin}_${i}b_${s}`)!.verts), apex = q.filter((v) => other.some((w) => near(v, w)));
      const root = (v: V3, from: V3[]) => { const k = from.findIndex((w) => near(v, w)), next = from[(k + 1) % 4]; return apex.some((w) => near(w, next)) ? from[(k + 3) % 4] : next; };
      d.era(a.id, () => { d.soup('paint', (m) => { for (const v of apex) { const r = root(v, q), half = mid3(r, root(v, other)), n = polyNormal([v, r, half]), back: V3 = [-n[0], -n[1], -n[2]]; m.tri(v, r, half, n, n, n); m.tri(v, r, half, back, back, back); } }); });
    }
  }
}
const soft = (pts: V3[]) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return [mid3(p, q, 0.25), mid3(p, q, 0.75)]; });
export function castDome(d: Detailer, c: CastPlan): void {
  const zc = -0.2, half = [c.brow, c.ear, c.hip, c.tail], ring = (y: number, x: number, f: number, b: number): V3[] => {
    const at = ([px, pz]: readonly [number, number], s: number): V3 => [px * x * s, y, zc + (pz - zc) * (pz > zc ? f : b)];
    return soft(soft([...half.map((p) => at(p, 1)), ...[...half].reverse().map((p) => at(p, -1))]));
  }, up = c.roofY - c.browY;
  d.skin('cast', [ring(0, 0.98, 0.97, 0.98), ring(0.05, 1.03, 1.02, 1.03), ring(c.browY * 0.5, 1.03, 1.01, 1.03), ring(c.browY * 0.82, 1, 0.96, 1), ring(c.browY, 0.96, 0.89, 0.97), ring(c.browY + up * 0.55, 0.87, 0.72, 0.9), ring(c.roofY - 0.02, 0.79, 0.5, 0.82), ring(c.roofY + 0.004, 0.7, 0.36, 0.72), ring(c.roofY + 0.006, 0, 0, 0)], [0, 0, 1], { closed: true });
}
