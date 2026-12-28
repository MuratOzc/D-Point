import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { part, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, PITCH = 0.153, WIDE = 0.584, AXLE = 0.345;
export const BOGIES = [1.475, 0, -1.473];
const REACH = 0.435;

function wheel(r: number, half: number, gap: number, o: { hub: number; nuts: number; nut: number; tyre: number; seg?: number }): PartGeo {
  return part((s) => {
    const ri = r - o.tyre, seg = o.seg ?? 23, a = gap / 2, b = half;
    s.spin('rubber', [[ri, a], [r, a], [r, b - 0.012], [r - 0.012, b], [ri, b]], seg);
    s.spin('base', [[ri + 0.002, b - 0.006], [ri - 0.016, b - 0.004], [ri - 0.026, b - 0.05], [o.hub * 1.5, b - 0.056], [o.hub * 1.4, b - 0.04], [o.hub, b - 0.036], [o.hub * 0.92, b + 0.005], [o.hub * 0.6, b + 0.016], [0, b + 0.018]], seg);
    s.spin('base', [[0.03, a + 0.03], [ri, a + 0.006]], 11);
    s.spin('rubber', [[ri, -b], [r, -b], [r, -a], [ri, -a]], 15);
    s.spin('base', [[0.03, -b + 0.04], [ri, -b + 0.006]], 11).spin('base', [[ri, -a - 0.004], [o.hub, -a - 0.05]], 11);
    s.spin('dark', [[o.hub * 0.8, -a - 0.05], [o.hub * 0.8, a + 0.04]], 10);
    s.spokes(o.nuts, () => { s.bolt([b - 0.042, (o.hub * 1.45 + ri) / 2 - 0.012, 0], [1, 0, 0], o.nut, o.nut * 0.95, 'base'); });
  });
}

const drive = (): PartGeo => part((s) => {
  for (const x of [0.255, -0.255]) teeth(s, 'steel', 13, 0.252, 0.352, 0.036, x, 0.168);
  s.spin('base', [[0.176, -0.27], [0.2, -0.262], [0.2, 0.262], [0.176, 0.276], [0.166, 0.276], [0.16, 0.19]], 28);
  s.spin('base', [[0.162, 0.192], [0.09, 0.186], [0.085, 0.215], [0.05, 0.222], [0, 0.222]], 22);
  s.spin('base', [[0.03, -0.24], [0.19, -0.25]], 16);
  s.spokes(6, () => { s.bolt([0.187, 0.125, 0], [1, 0, 0], 0.02, 0.022, 'base'); });
});

const link = (): PartGeo => part((s) => {
  const t = 0.046;
  for (const k of [1, -1]) {
    s.block('track', [k * 0.142, 0, 0], [0.262, t, PITCH * 0.95], 'YyZz', { Y: 0.3, y: 0.35 });
    s.block('track', [k * 0.16, -t * 0.7, 0.006], [0.235, t * 0.4, PITCH * 0.36], 'XxyZz', { y: 0.3 }, [0, k * 0.3, 0]);
    s.block('track', [k * 0.05, -t * 0.7, -0.03], [0.07, t * 0.4, PITCH * 0.36], 'yZz', { y: 0.3 });
    s.block('steel', [k * (WIDE / 2 - 0.004), 0, PITCH * 0.5], [0.042, 0.058, PITCH * 0.74], `${k > 0 ? 'X' : 'x'}YyZz`, { Y: 0.5, y: 0.5 });
  }
  s.block('track', [0, 0, PITCH * 0.5], [0.07, t, PITCH * 0.6], 'YyZz', { Y: 0.3, y: 0.6 });
  s.block('track', [0, t / 2 + 0.045, PITCH * 0.5], [0.05, 0.1, PITCH * 0.42], 'XxYZz', { Y: 0.5 });
});

const crank = (k: 1 | -1): PartGeo => part((s) => {
  const p = (z: number, y: number): [number, number] => [-k * z, y];
  s.extrude('hull', 'base', [p(-0.03, -0.05), p(0.36, -0.185), p(0.42, -0.1), p(0.36, 0.05), p(0.33, 0.37), p(0.27, 0.39), p(0.16, 0.24), p(0.13, 0.12), p(-0.04, 0.05)], 0.1, [-0.05, 0, 0], [0, HALF, 0], 0.01);
  s.rod('base', [-0.13, 0, 0], [0.2, 0, 0], 0.052, 9).rod('steel', [-0.08, -0.12, k * 0.36], [0.08, -0.12, k * 0.36], 0.05, 8);
  s.rod('base', [-0.08, 0.36, k * 0.3], [0.13, 0.36, k * 0.3], 0.035, 9);
});

export function bogie(s: Shop, z: number): void {
  s.at([1.13, 0, z], () => {
    s.slab('base', [-0.23, 0.6, 0], [0.16, 0.42, 0.34], 0.03).slab('base', [0, 0.47, 0], [0.24, 0.15, 0.3], 0.025);
    for (const q of [0.075, -0.075]) s.lathe('hull', 'base', [[0.062, 0.1], [0.06, 0.135], [0.045, 0.14], [0.043, 0.128], [0, 0.128]], [0, 0.47, q], [0, HALF, 0], 10);
    s.lathe('hull', 'base', [[0, -0.2], [0.075, -0.19], [0.08, -0.15], [0.105, -0.145], [0.108, -0.1], [0.098, -0.09], [0.098, 0.06], [0.112, 0.07], [0.112, 0.12], [0.085, 0.13], [0.075, 0.19], [0, 0.2]], [0.08, 0.665, 0], [0, 0, 0], 15);
    for (const q of [-0.08, -0.03, 0.02]) s.lathe('hull', 'dark', [[0.101, q - 0.006], [0.101, q + 0.006]], [0.08, 0.665, 0], [0, 0, 0], 15);
    s.rod('base', [0.13, 0.835, 0.34], [0.13, 0.835, -0.02], 0.03, 10).rod('base', [0.13, 0.835, 0.02], [0.13, 0.835, -0.3], 0.044, 12);
    s.slab('base', [0.13, 0.875, -0.29], [0.1, 0.15, 0.085], 0.02).slab('base', [-0.02, 0.86, -0.27], [0.26, 0.05, 0.06], 0.01);
  });
}

const spots = (list: number[], y: number, r: number, dx = 0): WheelSpot[] => list.map((z) => ({ y, z, r, dx }));
export const shermanGear = (): RunningGear => ({
  roadWheels: spots(BOGIES.flatMap((z) => [z + REACH, z - REACH]), AXLE, 0.26),
  wheelGeo: wheel(0.26, 0.215, 0.11, { hub: 0.062, nuts: 8, nut: 0.02, tyre: 0.046 }),
  sprocket: { y: 0.745, z: 2.38, r: 0.292 }, sprocketGeo: drive(),
  idler: { y: 0.75, z: -2.5, r: 0.29 }, idlerGeo: wheel(0.29, 0.215, 0.11, { hub: 0.075, nuts: 10, nut: 0.018, tyre: 0.035, seg: 26 }),
  rollers: spots([0.755, -0.73], 0.89, 0.16), rollerGeo: wheel(0.16, 0.2, 0.1, { hub: 0.038, nuts: 6, nut: 0.013, tyre: 0.024, seg: 17 }),
  extra: [{ spots: spots([1.5, 0.03, -1.43], 0.945, 0.1, -0.13), geo: wheel(0.1, 0.07, 0.03, { hub: 0.03, nuts: 0, nut: 0, tyre: 0.018, seg: 11 }) }],
  arms: ([1, -1] as const).map((k) => ({ spots: spots(BOGIES.map((z) => z + k * REACH), AXLE, 0.26), geo: crank(k), from: [0.125, -k * 0.36] as [number, number] })),
  linkGeo: link(), linkPitch: PITCH, linkOffset: 0.026, sag: 0.02, grip: PITCH / 2,
});
