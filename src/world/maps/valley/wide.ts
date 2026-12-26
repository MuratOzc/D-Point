import type { Plan } from '../../design/plan.ts';
import { Farm, leanOf } from '../../terrain/farm.ts';
import { Fields } from '../../terrain/fields.ts';
import { Noise, hash2 } from '../../terrain/noise.ts';
import { clamp, smooth } from '../../terrain/grid.ts';
import { Way, type WideDesign } from '../../design/wide.ts';
import type { Growth } from './cover.ts';
import type { Land } from './land.ts';
import { RUNWAY, type Layout } from './layout.ts';

const HOME = 2190;
const VILLAGES = [[190, 3050], [-560, -2880], [1500, 3420], [900, -3650], [-2050, -4300], [230, 7050], [180, -7000]] as const;
const strip = (x: number, z: number) => smooth(150, 230, Math.abs(x)) + smooth(960, 1080, Math.abs(Math.abs(z) - RUNWAY.z));

export function waysOf(L: Layout): { main: Way[]; lanes: Way[] } {
  const sides = [1, -1] as const, east = [[1680, 48], [1900, 58], [2250, 20], [2700, -30], [3300, 70], [3900, 178], [4400, 205], [6000, 200], [6600, 130], [7400, 40], [8300, 120]] as const;
  const main: Way[] = [
    new Way('z', [...[...east].reverse().map(([z, x]) => [-z, x] as const), [-1400, 60], [1400, 60], ...east]),
    ...sides.map((s) => new Way('x', [[-8300, 3300 * s], [-3200, 3120 * s], [-2300, 2950 * s], [-1400, 2820 * s], [-500, 2900 * s], [300, 3060 * s], [1300, 3260 * s], [2400, 3080 * s], [3400, 3250 * s], [8300, 3500 * s]])),
  ];
  const beside = (d: number) => new Way('z', Array.from({ length: 70 }, (_, k) => { const z = -8280 + k * 240; return [z, L.river.x(z) + d + 40 * Math.sin(z / 700)] as const; }));
  const lanes = [beside(-210), beside(250), new Way('z', [[-8300, 1700], [-5200, 1500], [-3300, 1640], [-2200, 1330], [0, 1500], [2200, 1420], [3400, 1590], [5400, 1420], [8300, 1650]]), ...sides.map((s) => new Way('x', [[-8300, 4700 * s], [-2400, 4300 * s], [-900, 4080 * s], [500, 4170 * s], [2300, 4390 * s], [8300, 4500 * s]]))];
  return { main, lanes };
}
export function farmOf(plan: Plan, L: Layout, land: Land): Farm {
  const { main, lanes } = waysOf(L), n = new Noise(plan.seed + 90), river = { off: (x: number, z: number) => L.river.shore(x, z), reach: 620 };
  return new Farm(new Fields(plan.fieldAngle, plan.seed), HOME, leanOf([river, ...[...main, ...lanes].map((w) => ({ off: (x: number, z: number) => w.off(x, z), reach: 420 }))], (x, z) => land.relief(x, z), (x, z) => plan.fieldAngle + 1.3 * n.n(x / 2100, z / 2100)));
}

export function wideOf(L: Layout, growth: Growth): WideDesign {
  const { main, lanes } = waysOf(L);
  return {
    main, lanes, river: true, farm: growth.farm,
    use: (x, z, y, slope, wood) => growth.tilled(x, z, slope, wood) * (1 - smooth(70, 130, y)) * smooth(-0.5, -0.28, growth.open(x, z)) * clamp(strip(x, z), 0, 1),
    houses(put, t) {
      const F = growth.fields, free = (x: number, z: number) => strip(x, z) > 0.9 && [...main, ...lanes].every((w) => Math.abs(w.off(x, z)) > 9) && Math.hypot(t.height(x + 8, z) - t.height(x - 8, z), t.height(x, z + 8) - t.height(x, z - 8)) < 3;
      for (const [k, [cx, cz]] of VILLAGES.entries()) for (let i = 0; i < 46; i++) {
        const a = i * 2.39996, r = 13 * Math.sqrt(i + 2) * (0.85 + 0.4 * hash2(i, k, 61)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (free(x, z)) put(x, z, -F.angle + (hash2(i, k, 62) < 0.5 ? 0 : Math.PI / 2) + 0.3 * (hash2(i, k, 63) - 0.5), 9 + 7 * hash2(i, k, 64), 8 + 1.5 * hash2(i, k, 65), 3.4 + 3 * hash2(i, k, 66), Math.floor(8 * hash2(i, k, 67)));
        else if (i === 0) put(cx + 14, cz, 0, 9, 9, 15, 2);
      }
      growth.farm.parcels(7000, ({ row, col, u, v, angle, point }) => {
        const p = point(u + 26, v + 24);
        if (F.hash(row, col, 14) > 0.075 || growth.tilled(p.x, p.z, 0, growth.woodFar(p.x, p.z, t.height(p.x, p.z), 0)) < 0.6) return;
        for (const [q, w, turn] of [[[0, 0], 17, 0], [[17, 13], 14, 1], [[-2, 24], 20, 0]] as const) {
          const b = point(u + 26 + q[0], v + 24 + q[1]);
          if (free(b.x, b.z)) put(b.x, b.z, -angle + (turn * Math.PI) / 2, w, 9, 4.2, Math.floor(8 * F.hash(row, col, 15 + turn)));
        }
      });
    },
  };
}
