import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { part, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const PITCH = 0.162, AXLE = 0.362, OFF = 0.0275, HALF = Math.PI / 2;
export const KV_WHEELS = [2.165, 1.269, 0.311, -0.571, -1.401, -2.165], KV_ROLLERS = [1.6, -0.227, -1.91];
export const KV_ARM: [number, number] = [0.2, -0.36];

function drum(s: Shop, r: number, x0: number, x1: number, seg: number, t = 0.022, lip = 0.03) {
  s.spin('dark', [[r - t, x0], [r, x0], [r, x1 - 0.004]], seg).spin('base', [[r, x1 - 0.004], [r - 0.005, x1], [r - t, x1]], seg);
  s.spin('base', [[r - t, x1], [r - t, x0 + lip]], seg);
}
const web = (s: Shop, n: number, r0: number, r1: number, x0: number, x1: number, t: number, phase = 0) => s.spokes(n, () => {
  s.extrude('hull', 'base', [[x0, r0], [x1, r0], [x1 - 0.045, (r0 + r1) / 2], [x1 - 0.02, r1], [x0, r1]], t, [0, 0, -t / 2], [0, 0, 0], 0);
}, phase);

const wheel = (r: number): PartGeo => part((s) => {
  drum(s, r, 0.055, 0.19, 24);
  web(s, 8, 0.075, r - 0.02, 0.06, 0.18, 0.026);
  s.spin('base', [[r - 0.02, 0.085], [0.2, 0.08]], 24).spin('base', [[0.2, 0.074], [r - 0.02, 0.074]], 14);
  s.spin('base', [[0.12, 0.07], [0.095, 0.1], [0.088, 0.21], [0.075, 0.222], [0.066, 0.214], [0, 0.216]], 18);
  drum(s, r, -0.19, -0.055, 14);
  s.spin('base', [[r - 0.02, -0.1], [0.05, -0.09]], 14).spin('base', [[0.05, -0.16], [r - 0.02, -0.16]], 14);
  s.spin('dark', [[0.085, -0.09], [0.085, 0.08]], 10);
});

const idler = (r: number): PartGeo => part((s) => {
  for (const k of [1, -1]) {
    const x = k * 0.115;
    s.spin('steel', [[r - 0.075, x - 0.03], [r - 0.02, x - 0.045], [r, x - 0.045], [r, x + 0.045], [r - 0.02, x + 0.045], [r - 0.03, x + 0.02], [r - 0.075, x + 0.015]], k > 0 ? 30 : 18);
    if (k > 0) s.spokes(6, () => { s.slab('base', [x - 0.005, 0.185, 0], [0.034, 0.19, 0.095], 0.01).slab('base', [x + 0.02, 0.2, 0], [0.04, 0.21, 0.018], 0.004); });
    else s.spin('base', [[0.05, x + 0.03], [r - 0.07, x + 0.02]], 12).spin('base', [[r - 0.07, x - 0.02], [0.05, x - 0.03]], 12);
  }
  s.spin('base', [[0.145, 0.1], [0.143, 0.17], [0.125, 0.215], [0.085, 0.245], [0.04, 0.256], [0, 0.258]], 22);
  s.spokes(6, () => { s.bolt([0.196, 0.128, 0], [1, 0.75, 0], 0.014, 0.012, 'base'); });
  s.spin('dark', [[0.09, -0.1], [0.09, 0.1]], 10);
});

const drive = (): PartGeo => part((s) => {
  for (const x of [0.2, -0.2]) teeth(s, 'steel', 16, 0.352, 0.428, 0.03, x, 0.25);
  s.spin('base', [[0.33, 0.215], [0.322, 0.236], [0.262, 0.242], [0.25, 0.232], [0.12, 0.24], [0.1, 0.255], [0, 0.257]], 32);
  s.spokes(16, () => { s.stud([0.238, 0.295, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
  s.spokes(12, () => { s.stud([0.232, 0.236, 0], [1, 0, 0], 0.01, 0.01, 'base'); });
  s.spin('base', [[0.29, -0.2], [0.27, -0.1], [0.27, 0.1], [0.29, 0.2]], 22).spin('base', [[0.01, -0.215], [0.3, -0.215]], 14);
});

const roller = (r: number): PartGeo => part((s) => {
  for (const k of [1, -1]) {
    const [a, b] = k > 0 ? [0.04, 0.13] : [-0.13, -0.04];
    s.spin('rubber', [[r - 0.03, a], [r, a], [r, b - 0.008], [r - 0.008, b], [r - 0.03, b]], k > 0 ? 20 : 11);
    if (k < 0) s.spin('base', [[0.03, a + 0.02], [r - 0.03, a + 0.01]], 10);
  }
  s.spin('base', [[r - 0.028, 0.128], [r - 0.042, 0.126], [r - 0.045, 0.08], [0.08, 0.075], [0.075, 0.13], [0.06, 0.145], [0, 0.147]], 18);
  s.spokes(6, () => { s.block('base', [0.1, 0.103, 0], [0.04, 0.05, 0.016], 'XZz'); });
  s.spin('dark', [[0.06, -0.05], [0.06, 0.05]], 9);
});

export const castLink = (WIDE: number): PartGeo => part((s) => {
  const t = 0.028, p = PITCH, foot = { y: 0.45 };
  s.block('track', [0, 0, 0], [WIDE * 0.43, t, p], 'XxYy');
  for (const k of [1, -1]) {
    const out = k > 0 ? 'X' : 'x';
    s.block('track', [k * WIDE * 0.41, 0, 0], [WIDE * 0.171, t, p], 'XxYy');
    s.block('track', [k * WIDE * 0.165, -0.026, 0], [0.03, 0.026, p * 0.56], 'Xxy', foot);
    s.block('track', [k * (WIDE / 2 - 0.018), -0.002, p * 0.5], [0.058, 0.056, 0.054], `${out}YyZz`, { y: 0.4, [out]: 0.4 });
    s.block('track', [k * WIDE * 0.243, -0.002, p * 0.46], [0.07, 0.048, 0.044], 'yZz', { y: 0.4 });
  }
  for (const z of [0.33, -0.33]) s.block('track', [0, -0.018, z * p], [WIDE * 0.93, 0.044, 0.022], 'XxyZz', foot);
  s.block('track', [0, -0.004, p * 0.48], [0.09, 0.05, 0.04], 'yZz', { y: 0.4 });
  s.extrude('hull', 'track', [[-0.045, 0], [0.045, 0], [0.014, 0.1], [-0.014, 0.1]], 0.036, [0, t / 2, -0.018], [0, HALF, 0], 0);
});

const arm = (): PartGeo => part((s) => {
  const [dy, dz] = KV_ARM, l = Math.hypot(dy, dz);
  s.slab('base', [0, -dy / 2, -dz / 2], [0.09, 0.11, l], [Math.atan2(dy, -dz), 0, 0], 0.012);
  s.lathe('hull', 'base', [[0.115, -0.09], [0.115, 0.05], [0.1, 0.075], [0, 0.08]], [0, 0, 0], [0, HALF, 0], 16);
  for (let i = 0; i < 6; i++) s.stud([0.078, Math.cos(i * 1.047) * 0.065, Math.sin(i * 1.047) * 0.065], [1, 0, 0], 0.013, 0.01, 'base');
  s.rod('steel', [-0.08, -dy, -dz], [0.08, -dy, -dz], 0.055, 10);
});

const spots = (list: number[], y: number, r: number, dx?: number): WheelSpot[] => list.map((z) => ({ y, z, r, dx }));
export const kvGear = (): RunningGear => ({
  roadWheels: spots(KV_WHEELS, AXLE, 0.3), wheelGeo: wheel(0.3),
  idler: { y: 0.87, z: 2.79, r: 0.33 }, idlerGeo: idler(0.33),
  sprocket: { y: 0.706, z: -2.889, r: 0.385 }, sprocketGeo: drive(),
  rollers: spots(KV_ROLLERS, 0.94, 0.17), rollerGeo: roller(0.17),
  arms: [{ spots: spots(KV_WHEELS, AXLE, 0.3, -0.32), geo: arm(), from: KV_ARM }],
  linkGeo: castLink(0.7), linkPitch: PITCH, linkOffset: OFF, sag: 0.07,
});
