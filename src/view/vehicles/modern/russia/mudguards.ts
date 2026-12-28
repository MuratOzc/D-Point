import type { V3 } from '../../../../core/types/ids.ts';
import type { Detailer } from '../detail.ts';
import { facets } from './parts.ts';

/** One cross-section of a pressed mudguard: flat top from `xi`, rolled over the outer edge by `r` and `drop`, then down to `low`. */
interface Rib { z: number; y: number; xi: number; xo: number; r: number; drop: number; sweep: number; low: number; back: number; foot: V3; }
const blend = (ribs: readonly Rib[], w: readonly number[]): Rib => {
  const f = (g: (r: Rib) => number) => ribs.reduce((s, r, i) => s + g(r) * w[i]!, 0);
  return { z: f((r) => r.z), y: f((r) => r.y), xi: f((r) => r.xi), xo: f((r) => r.xo), r: f((r) => r.r), drop: f((r) => r.drop), sweep: f((r) => r.sweep), low: f((r) => r.low), back: f((r) => r.back), foot: [f((r) => r.foot[0]), f((r) => r.foot[1]), f((r) => r.foot[2])] };
};
const over = (r: Rib): V3[] => [
  [r.xi, r.y, r.z], [(r.xi + r.xo - r.r) / 2, r.y, r.z],
  ...Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * (Math.PI / 2), k = 1 - Math.cos(a); return [r.xo - r.r + r.r * Math.sin(a), r.y - r.drop * k, r.z + r.sweep * k]; }),
  [r.xo, (r.y - r.drop + r.low) / 2, r.z + (r.sweep + r.back) / 2], [r.xo, r.low, r.z + r.back],
];
/** Straight lid from the first rib to the second, then one round sweep to the last: ribs two to five steer a Bezier curve. */
function pressed(d: Detailer, ribs: readonly [Rib, Rib, Rib, Rib, Rib]): void {
  const [a, ...nose] = ribs, n = 14;
  const all = [a, blend([a, nose[0]], [0.5, 0.5]), ...Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return blend(nose, [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]); })];
  const lid = all.map(over), end = lid.at(-1)!, back = lid[0]!;
  d.skin('paint', lid, [0, 1, 0.3], { both: true });
  d.skin('paint', all.map((r): V3[] => [[r.foot[0], r.foot[1], r.z + r.foot[2]], [r.xi, r.y, r.z]]), [-1, 0.2, 0], { both: true });
  facets(d, [back, back.map(([x, , z]): V3 => [x, a.low, z])]);
  d.wire('paint', [[ribs[4].foot[0], ribs[4].foot[1], ribs[4].z + ribs[4].foot[2]], ...end], 0.009, 5);
}
export function guard72(d: Detailer): void {
  d.both(() => {
    pressed(d, [
      { z: 1.9, y: 1.4, xi: 1.09, xo: 1.79, r: 0.11, drop: 0.08, sweep: 0, low: 1.1, back: 0, foot: [1.09, 1.3, 0] },
      { z: 2.66, y: 1.31, xi: 1.09, xo: 1.805, r: 0.13, drop: 0.11, sweep: 0, low: 0.94, back: 0, foot: [0.97, 1.02, 0] },
      { z: 2.95, y: 1.275, xi: 1.08, xo: 1.81, r: 0.16, drop: 0.14, sweep: 0, low: 0.88, back: 0, foot: [0.92, 0.96, 0] },
      { z: 3.46, y: 1.16, xi: 1.08, xo: 1.815, r: 0.24, drop: 0.13, sweep: -0.2, low: 0.82, back: -0.28, foot: [0.88, 0.9, -0.04] },
      { z: 3.46, y: 0.885, xi: 1.12, xo: 1.805, r: 0.34, drop: 0.06, sweep: -0.3, low: 0.8, back: -0.36, foot: [0.96, 0.885, -0.07] },
    ]);
    d.stand([0, 1.186, 3.17], [0, 0.924, 0.382], () => { d.block('paint', [1.375, 0, 0], [0.55, 0.012, 0.05], { ch: 0.004 }).bolts([1.14, 0.012, 0], [1.61, 0.012, 0], 7, 0.012); });
    d.bx('paint', [1.375, 1.312, 2.66], [0.55, 0.012, 0.03]);
    d.stand([0, 1.295, 2.76], [0, 0.99, 0.14], () => { d.bolts([1.18, 0, 0], [1.59, 0, 0], 3, 0.015); });
  });
}
export function guard80(d: Detailer): void {
  d.both(() => {
    pressed(d, [
      { z: 1.95, y: 1.4, xi: 1.09, xo: 1.79, r: 0.1, drop: 0.07, sweep: 0, low: 1.1, back: 0, foot: [1.09, 1.3, 0] },
      { z: 2.6, y: 1.29, xi: 1.085, xo: 1.805, r: 0.12, drop: 0.1, sweep: 0, low: 0.97, back: 0, foot: [1.03, 1.13, 0] },
      { z: 2.95, y: 1.235, xi: 1.06, xo: 1.81, r: 0.16, drop: 0.14, sweep: 0, low: 0.75, back: 0, foot: [0.98, 0.98, 0] },
      { z: 3.22, y: 1.05, xi: 1.03, xo: 1.83, r: 0.26, drop: 0.16, sweep: -0.06, low: 0.62, back: -0.1, foot: [0.96, 0.85, 0] },
      { z: 3.4, y: 0.755, xi: 1.04, xo: 1.86, r: 0.36, drop: 0.13, sweep: -0.2, low: 0.56, back: -0.3, foot: [1.0, 0.745, 0] },
    ]);
    d.stand([0, 1.225, 2.85], [0, 0.93, 0.36], () => { d.block('paint', [1.36, 0, 0], [0.54, 0.012, 0.05], { ch: 0.004 }).bolts([1.12, 0.012, 0], [1.6, 0.012, 0], 6, 0.012); });
    for (const x of [1.16, 1.42, 1.66]) d.stand([x, 1.36, 2.2], [0, 1, 0], () => { d.nut([0, -0.02, 0], 0.02, 0.03); });
  });
}
