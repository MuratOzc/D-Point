import { Farm, leanOf } from '../../terrain/farm.ts';
import { Fields } from '../../terrain/fields.ts';
import { hash2, type Noise } from '../../terrain/noise.ts';
import { clamp, smooth } from '../../terrain/grid.ts';
import { Way, type WideDesign } from '../../design/wide.ts';
import { STRIP, type Canal } from './layout.ts';

export const MAIN: readonly Way[] = [
  new Way('z', [[-8300, 60], [-6000, 190], [-3600, 190], [-2300, 60], [-1300, -10], [-606, 42], [0, 30], [606, 8], [1300, 60], [2300, 40], [3600, 180], [6000, 190], [8300, 20]]),
  new Way('x', [[-8300, 420], [-4200, 260], [-2200, -90], [-1100, 40], [0, 0], [1100, -50], [2400, 120], [4600, -160], [8300, 60]]),
];
export const RAILS: readonly Way[] = [new Way('z', [[-8300, 1500], [-4200, 900], [-2200, 640], [-1200, 505], [-444, 467], [0, 440], [448, 467], [1200, 520], [2400, 690], [4300, 1020], [8300, 1700]])];
export const suburb = (x: number, z: number): number => 1 - smooth(1500, 3300, Math.hypot(x, z));

export function wideOf(n: Noise, canal: Canal, seed: number, height: (x: number, z: number) => number): WideDesign {
  const clear = (x: number, z: number) => clamp(smooth(150, 230, Math.abs(x)) + smooth(760, 860, Math.abs(Math.abs(z) - STRIP.z)), 0, 1);
  const lead = (reach: number, off: (x: number, z: number) => number) => ({ reach, off });
  const farm = new Farm(new Fields(0, seed), 0, leanOf([lead(700, (x, z) => canal.off(x, z)), ...[...MAIN, ...RAILS].map((w) => lead(520, (x, z) => w.off(x, z)))], height, (x, z) => 1.4 * n.n(x / 2300 + 8, z / 2300)));
  return {
    main: MAIN, lanes: RAILS, river: true, farm,
    use: (x, z, y, slope, wood) => smooth(1500, 1900, Math.hypot(x, z) + 300 * n.n(x / 400, z / 400)) * (1 - smooth(0.1, 0.2, slope)) * (1 - smooth(0.05, 0.3, wood)) * (1 - smooth(160, 260, y)) * smooth(-0.45, -0.2, n.fbm(x / 1400 + 5, z / 1400, 3)) * smooth(60, 90, Math.abs(canal.off(x, z))) * clear(x, z),
    houses(put) {
      for (let j = -96; j <= 96; j++) for (let i = -88; i <= 88; i++) {
        const u = i * 34 + 14 * Math.floor(i / 4) + 6 * (hash2(i, j, 71) - 0.5), v = j * 27 + 14 * Math.floor(j / 2) + 4 * (hash2(i, j, 72) - 0.5), x = u + 24 * Math.sin(v / 210), z = v + 24 * Math.sin(u / 260), r = Math.hypot(x, z), road = Math.min(...MAIN.map((w) => Math.abs(w.off(x, z))));
        const chance = 0.9 * smooth(0.02, 0.16, n.fbm(x / 620 + 9, z / 620, 3) + 0.45 * suburb(x, z) - 0.24) + 0.7 * (1 - smooth(30, 80, road)) * suburb(x, z);
        if (r < 1330 + 200 * hash2(i, j, 73) || road < 14 || Math.abs(RAILS[0].off(x, z)) < 18 || Math.abs(canal.off(x, z)) < 72 || clear(x, z) < 1 || hash2(i, j, 74) > chance) continue;
        const big = hash2(i, j, 75) > 0.9;
        put(x, z, -0.1 * Math.cos(x / 260), big ? 28 : 10 + 6 * hash2(i, j, 77), big ? 13 : 9, big ? 7 : 4.5 + 3.5 * hash2(i, j, 78), Math.floor(8 * hash2(i, j, 79)));
      }
    },
  };
}
