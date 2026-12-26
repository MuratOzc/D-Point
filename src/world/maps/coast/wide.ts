import { Fields } from '../../terrain/fields.ts';
import { clamp, smooth } from '../../terrain/grid.ts';
import { hash2 } from '../../terrain/noise.ts';
import { Way, type WideDesign } from '../../design/wide.ts';
import { FIELD_ANGLE } from './fields.ts';
import { RUNWAY, type Layout } from './layout.ts';

const SEED = 7, ROW = 132, VILLAGES = [[-560, 3000], [620, 3650], [-520, -3300], [900, -2900], [1500, 6900], [-500, -6900]] as const;

export function wideOf(L: Layout): WideDesign {
  const F = new Fields(FIELD_ANGLE, SEED, ROW), n = L.n, sides = [1, -1] as const, clear = (x: number, z: number) => clamp(smooth(150, 230, Math.abs(x - RUNWAY.x)) + smooth(900, 1020, Math.abs(Math.abs(z) - RUNWAY.z)), 0, 1);
  const beside = (d: number) => new Way('z', Array.from({ length: 56 }, (_, k) => { const z = -8250 + k * 300; return [z, L.xOfShore(z, d) + 40 * Math.sin(z / 540)] as const; }));
  const main = [new Way('z', [[-8300, 900], [-6400, 420], [-4400, 360], [-3000, 250], [-2000, 90], [-1215, 60], [0, 60], [1215, 60], [2000, 20], [3000, 200], [4400, 350], [6400, 390], [8300, 900]])];
  const lanes = [beside(210), new Way('z', [[-8300, 2300], [-5200, 1700], [-3100, 1250], [-2100, 1100], [0, 1200], [2100, 1050], [3200, 1320], [5200, 1600], [8300, 2200]]), ...sides.map((s) => new Way('x', [[-8300, 2700 * s], [-900, 2780 * s], [200, 2640 * s], [1300, 2860 * s], [2600, 2700 * s], [8300, 3100 * s]]))];
  const use = (x: number, z: number, y: number, slope: number, wood: number) => smooth(110, 190, L.shore(x, z)) * (1 - smooth(0.12, 0.22, slope)) * (1 - smooth(0.03, 0.25, wood)) * (1 - smooth(120, 200, y)) * smooth(-0.12, 0.12, n.fbm(x / 900 + 14, z / 900, 3)) * clear(x, z);
  return {
    main, lanes, river: false, use,
    houses(put, t) {
      const free = (x: number, z: number) => clear(x, z) > 0.9 && L.shore(x, z) > 60 && [...main, ...lanes].every((w) => Math.abs(w.off(x, z)) > 9);
      for (const [k, [cx, cz]] of VILLAGES.entries()) for (let i = 0; i < 40; i++) {
        const a = i * 2.39996, r = 11 * Math.sqrt(i + 1) * (0.85 + 0.35 * hash2(i, k, 61)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (free(x, z)) put(x, z, 0.4 * (hash2(i, k, 63) - 0.5) + (hash2(i, k, 62) < 0.5 ? 0 : Math.PI / 2), 8 + 5 * hash2(i, k, 64), 8, 4 + 3 * hash2(i, k, 66), Math.floor(8 * hash2(i, k, 67)));
      }
      for (let row = -56; row < 56; row++) for (let col = -20; col < 40; col++) {
        const p = F.toWorld(col * F.colW(row) - F.colOff(row) + 22, row * ROW + 20);
        if (F.hash(row, col, 14) < 0.05 && Math.abs(p.x) < 4200 && use(p.x, p.z, t.height(p.x, p.z), 0, 0) > 0.5 && free(p.x, p.z)) { put(p.x, p.z, -FIELD_ANGLE, 15, 9, 5, Math.floor(8 * F.hash(row, col, 15))); put(p.x + 16, p.z + 9, 1.45, 11, 7, 3.6, Math.floor(8 * F.hash(row, col, 16))); }
      }
    },
  };
}
