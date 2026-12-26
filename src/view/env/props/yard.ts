import { Kit, mat, type P3 } from './kit.ts';
import type { Maker } from './registry.ts';

export const PYLON_POINTS: readonly P3[] = [[-2.9, 17.2, 0], [-2.2, 20.2, 0], [2.2, 20.2, 0], [2.9, 17.2, 0]];
export const rag: Maker = ([hx, , hz], _variant, seed, lod, site) => {
  const k = new Kit(), n = lod ? 5 : 14, f = (u: number, v: number): P3 => {
    const x = (u * 2 - 1) * hx * 0.62 + 0.3 * Math.sin(v * 9 + seed), z = (v * 2 - 1) * hz * 0.7 + 0.25 * Math.sin(u * 11 - seed), edge = Math.min(1, 5 * Math.min(u, 1 - u, v, 1 - v));
    return [x, site.ground(x, z) + 0.03 + edge * (0.1 + 0.09 * Math.sin(u * 17 + v * 6 + seed) + 0.07 * Math.sin(v * 23 - u * 9)), z];
  }, m = mat('plaster', 0.9, 0xa8906a);
  k.sheet(n, n, (u, v) => f(u, 1 - v), m, { size: [hx * 1.3, hz * 1.4] });
  return k;
};
