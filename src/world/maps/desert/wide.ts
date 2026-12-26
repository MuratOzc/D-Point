import { Way, type WideDesign } from '../../design/wide.ts';
import { hash2 } from '../../terrain/noise.ts';

export function wideOf(): WideDesign {
  const south = [[2170, 205], [2700, 190], [3300, 110], [3900, 190], [4500, 250], [6000, 255], [6900, 120], [8300, -240]] as const;
  const main = [new Way('z', [...[...south].reverse().map(([z, x]) => [-z, -x] as const), [-1560, -170], [1560, 170], ...south])];
  const lanes = [
    new Way('x', [[-8300, 900], [-5200, 260], [-3600, 540], [-2300, 380], [0, 300], [2300, -320], [3700, -560], [5400, -240], [8300, -800]]),
    new Way('z', [[-8300, -2900], [-5400, -2100], [-3400, -1300], [-2200, -960], [0, -700], [2200, -640], [3500, -900], [5300, -1700], [8300, -2600]]),
  ];
  return {
    main, lanes, river: false, use: () => 0,
    houses(put) {
      for (const [k, [cx, cz]] of ([[-2900, 470], [-1180, -3050], [2650, -380], [330, 3450], [-560, 3080]] as const).entries()) for (let i = 0; i < 22; i++) {
        const a = i * 2.39996, r = 11 * Math.sqrt(i + 1) * (0.85 + 0.4 * hash2(i, k, 61)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if ([...main, ...lanes].every((w) => Math.abs(w.off(x, z)) > 9)) put(x, z, 0.25 * (hash2(i, k, 63) - 0.5), 8 + 6 * hash2(i, k, 64), 7 + 5 * hash2(i, k, 65), 3.4 + 2.6 * hash2(i, k, 66), Math.floor(8 * hash2(i, k, 67)));
      }
    },
  };
}
