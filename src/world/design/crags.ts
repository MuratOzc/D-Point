import type { V3 } from '../../core/types/ids.ts';
import { hash2 } from '../terrain/noise.ts';
import type { Scatter } from './scatter.ts';

/** Half extents to choose from. Of the looks in art/props/nature/cliff.py only this one goes into a slope: 1 vanishes in it, of 0 and 2 the tops of the lower blocks lie on it like loose sheets. */
const LOOK = 3, CRAGS: readonly V3[] = [[5.4, 4.6, 2.4], [7.6, 3.9, 2.7], [4.6, 3.4, 2.1]];
const FOOT = [...[-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].flatMap((u) => [0, 0.5, 1].map((v) => [u, v, 0.15] as const)), ...[-1, 1].flatMap((u) => [-0.5, -1, -1.5].map((v) => [u, v, 0.15 - v * 0.5] as const)), ...([[-0.6, 0.7, 0.43], [0.1, 0.8, 0.3], [-0.2, -1.05, 0.95], [0.2, -1.05, 0.95]] as const)];
const FACE = [[-0.4, 0.6, 0.75], [0.4, 0.6, 0.72], [0, 0.1, 0.85], [-0.4, -0.4, 0.82], [0.4, -0.5, 0.88]] as const;
const SHOWN = 2;
export function crags(s: Scatter, most: number, at: (a: number, b: number) => { x: number; z: number }, big = 1.8): void {
  const seed = s.plan.seed, H = (x: number, z: number) => s.t.height(x, z);
  for (let k = 0, made = 0; k < 24000 && made < most; k++) {
    const r = (i: number) => hash2(k, 90 + i, seed), { x, z } = at(r(0), r(1)), gx = (H(x + 5, z) - H(x - 5, z)) / 10, gz = (H(x, z + 5) - H(x, z - 5)) / 10, slope = Math.hypot(gx, gz);
    if (slope < 0.82 || s.taken(x, z)) continue;
    const full = CRAGS[Math.floor(r(2) * CRAGS.length)], yaw = Math.atan2(-gx, -gz), c = Math.cos(yaw), n = Math.sin(yaw), top = 0.8 + (big - 0.8) * r(3) ** 2;
    for (const f of [top, top * 0.75, top * 0.55]) {
      const half = full.map((h) => h * f) as [number, number, number], tall = half[1] * 2, G = (u: number, v: number) => H(x + c * u * half[0] + n * v * half[2], z - n * u * half[0] + c * v * half[2]);
      if (s.t.edge(x, z) < half[0] + 3 || s.plan.clearance(x, z) < 0.95 || !s.free(x, z, yaw, half[0] * 0.8, half[2], 2)) continue;
      const y = Math.min(G(0, -1.7) - tall + 0.3, ...FOOT.map(([u, v, up]) => G(u, v) - up * tall)) - 0.2;
      if (Math.max(...FACE.map(([u, v, up]) => y + up * tall - G(u, v))) < SHOWN) continue;
      s.add({ kind: 'crag', x, z, yaw, half, variant: LOOK, y });
      s.mark(x, z, yaw, half[0], half[2]);
      made++;
      break;
    }
  }
}
