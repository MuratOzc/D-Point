import { hash2 } from '../../terrain/noise.ts';
import { smooth } from '../../terrain/grid.ts';
import { Way, type WideDesign } from '../../design/wide.ts';

const HAMLETS = [[330, 2900], [-520, 3300], [300, -3050], [-430, -2700], [420, 7300], [-380, -7100]] as const;

export function wideOf(): WideDesign {
  const south = [[1890, -20], [2200, 20], [2900, 190], [3700, 215], [4400, 210], [6100, 205], [7000, 60], [8300, 500]] as const;
  const main = [new Way('z', [...[...south].reverse().map(([z, x]) => [-z, z > 7500 ? -x : x] as const), [-1200, -40], [1200, -40], ...south])];
  const lanes = [new Way('z', [[-8300, -1300], [-6500, -620], [-4200, -560], [-2600, -470], [-1730, -520], [0, -600], [1730, -520], [2600, -560], [4200, -470], [6500, -560], [8300, 900]])];
  return {
    main, lanes, river: false, use: () => 0,
    houses(put) {
      for (const [k, [cx, cz]] of HAMLETS.entries()) for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, r = 15 * Math.sqrt(i + 1) * (0.8 + 0.5 * hash2(i, k, 61)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 1.5;
        if ([...main, ...lanes].every((w) => Math.abs(w.off(x, z)) > 10)) put(x, z, 0.3 * (hash2(i, k, 63) - 0.5) + (hash2(i, k, 62) < 0.6 ? 0 : Math.PI / 2), 9 + 5 * hash2(i, k, 64), 8, 3.4 + 2 * hash2(i, k, 66), Math.floor(8 * hash2(i, k, 67)));
      }
    },
  };
}
export const cleared = (x: number, z: number, n: number): number => smooth(2100, 2900, Math.abs(z) + 420 * n + 120 * Math.sin(x / 210));
