import { smooth } from '../terrain/grid.ts';
import type { Ground } from '../terrain/ground.ts';
import { hash2 } from '../terrain/noise.ts';
import type { Plan } from './plan.ts';
import type { MapDesign } from './recipe.ts';
import type { Terrain } from '../terrain/relief.ts';

export function plantScenery(D: MapDesign, t: Terrain, ground: Ground, plan: Plan): Float32Array {
  const S = D.scenery, out: number[] = [], seed = plan.seed, from = plan.size.ground + 54;
  if (!S) return new Float32Array(0);
  const ways = [...D.wide?.main ?? [], ...D.wide?.lanes ?? []], onWay = (x: number, z: number) => ways.some((w) => Math.abs(w.off(x, z)) < 9);
  const n = Math.floor((2 * S.half) / S.step), H = (x: number, z: number) => t.height(x, z);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -S.half + (i + hash2(i, j, seed + 40)) * S.step, z = -S.half + (j + hash2(i, j, seed + 41)) * S.step, e = Math.max(Math.abs(x), Math.abs(z));
      if (e < from || hash2(i, j, seed + 42) > 1 - 0.75 * smooth(from + 650, S.half, e)) continue;
      if (hash2(i, j, seed + 46) > 0.22 + 0.78 * smooth(from, from + 520, e + 160 * Math.sin((x + z) / 170) * Math.sin((x - z) / 230))) continue;
      const y = H(x, z), slope = Math.hypot(H(x + 12, z) - y, H(x, z + 12) - y) / 12;
      if (y < t.water + 2 || hash2(i, j, seed + 43) > (e < t.g.half ? ground.woodAt(x, z) : ground.woodFar(x, z, y, slope))) continue;
      const k = S.pick(x, z, y, hash2(i, j, seed + 44));
      if (k >= 0 && !onWay(x, z)) out.push(x, y, z, 0.8 + 0.6 * hash2(i, j, seed + 45), k);
    }
  }
  S.rows?.((x, z, kind, scale) => {
    const e = Math.max(Math.abs(x), Math.abs(z)), y = H(x, z);
    if (e > from && y > t.water + 2 && (e < t.g.half ? ground.woodAt(x, z) : ground.woodFar(x, z, y, 0)) < 0.3 && !onWay(x, z)) out.push(x, y, z, scale, kind);
  });
  return new Float32Array(out);
}
