import type { PartGeo, RunningGear } from '../../kit.ts';
import { part, row, swingArm, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, PITCH = 0.12;
export const DRIVE = { y: 0.7, z: 2.325, r: 0.356 }, IDLER = { y: 0.612, z: -2.465, r: 0.342 };
const BOGIES = [1.509, 0.503, -0.503, -1.509], ROLLERS = [1.42, 0.48, -0.52, -1.53], ROLL = 0.935;

export function pz4Link(s: Shop, spare = false): void {
  const m = 'track', y = { y: spare ? 0.2 : 1 };
  s.block(m, [0, -0.012, -0.036], [0.4, 0.046, 0.026], 'XxYyZz', { Y: 0.4, ...y });
  s.block(m, [0, 0, 0.05], [0.3, 0.026, 0.024], 'YyZz', { Y: 0.4, y: 0.5 });
  for (const k of [1, -1]) {
    s.block(m, [k * 0.172, 0, 0.008], [0.02, 0.026, 0.104], 'XxYy', { Y: 0.4, y: 0.5 }, [0, k * -0.42, 0]);
    s.block(m, [k * 0.125, 0, 0.012], [0.02, 0.03, 0.09], 'XxYy', { Y: 0.4, y: 0.5 }, [0, k * 0.12, 0]);
    s.block(m, [k * 0.062, 0, 0.01], [0.032, 0.03, 0.09], 'XxYy', { Y: 0.4, y: 0.5 }, [0, k * -0.2, 0]);
  }
  s.block(m, [0, 0.052, 0.012], [0.05, 0.085, 0.05], 'XxYZz', { Y: 0.9 });
}

const roadWheel = (seg: number): PartGeo => part((s) => {
  const r = 0.235, ri = 0.184, a = 0.045, b = 0.135;
  s.spin('rubber', [[ri, a], [r, a], [r, b - 0.012], [r - 0.012, b], [ri, b]], seg);
  s.spin('base', [[ri + 0.002, b - 0.005], [ri - 0.016, b - 0.003], [ri - 0.024, b - 0.045], [0.12, b - 0.058], [0.088, b - 0.05], [0.082, b + 0.004], [0.045, b + 0.01], [0.038, b + 0.026], [0, b + 0.026]], 17);
  s.spokes(8, () => { s.block('base', [b - 0.042, 0.115, 0], [0.036, 0.066, 0.015], 'XZz', { X: 0.5 }); });
  s.spokes(6, () => { s.stud([b + 0.004, 0.065, 0], [1, 0, 0], 0.011, 0.012, 'base'); }, 0.3);
  s.spin('rubber', [[ri, -b], [r, -b], [r, -a], [ri, -a]], 14);
  s.spin('base', [[0.03, -b + 0.04], [ri, -b + 0.006]], 10).spin('base', [[ri, -a - 0.004], [0.06, -a - 0.04]], 10);
  s.spin('base', [[0.03, a + 0.03], [ri, a + 0.006]], 10).spin('dark', [[0.06, -a - 0.04], [0.06, a + 0.03]], 8);
});
export const pz4SpareWheel = (): PartGeo => part((s) => {
  const r = 0.235, ri = 0.184, b = 0.05;
  for (const k of [1, -1]) s.at([k * 0.07, 0, 0], [0, k > 0 ? 0 : Math.PI, 0], () => {
    s.spin('rubber', [[ri, -b], [r, -b], [r, b - 0.01], [r - 0.01, b], [ri, b]], 20);
    s.spin('base', [[ri + 0.002, b - 0.005], [ri - 0.016, b - 0.003], [ri - 0.024, b - 0.045], [0.088, b - 0.05], [0.082, b + 0.004], [0.04, b + 0.012], [0, b + 0.012]], 16);
    s.spokes(8, () => { s.block('base', [b - 0.036, 0.115, 0], [0.036, 0.066, 0.015], 'XYZz'); });
  });
});

const roller = (): PartGeo => part((s) => {
  const r = 0.12;
  for (const x of [0.045, -0.115]) s.spin('steel', [[r - 0.026, x], [r, x], [r, x + 0.07], [r - 0.02, x + 0.07], [r - 0.03, x + 0.045], [0.045, x + 0.04]], x > 0 ? 14 : 9);
  s.spin('base', [[0.045, -0.1], [0.045, 0.1], [0.036, 0.13], [0, 0.13]], 9);
});

const drive = (): PartGeo => part((s) => {
  for (const x of [0.155, -0.155]) teeth(s, 'steel', 20, 0.345, 0.412, 0.034, x, 0.27);
  s.spin('base', [[0.268, 0.1], [0.268, 0.176], [0.29, 0.182], [0.322, 0.182], [0.322, 0.17]], 26);
  s.spin('base', [[0.262, 0.17], [0.262, 0.1]], 22);
  s.spokes(16, () => { s.stud([0.182, 0.306, 0], [1, 0, 0], 0.011, 0.012, 'base'); });
  s.spokes(8, () => { for (const k of [1, -1]) s.block('base', [0.14, 0.205, k * 0.025], [0.07, 0.15, 0.017], 'XZz', { X: 0.6 }, [k * 0.17, 0, 0]); });
  s.spin('base', [[0.14, -0.12], [0.14, 0.165], [0.162, 0.17], [0.162, 0.186], [0.15, 0.194], [0, 0.194]], 24);
  s.spokes(12, () => { s.bolt([0.192, 0.126, 0], [1, 0, 0], 0.018, 0.026, 'steel'); }).bolt([0.192, 0, 0], [1, 0, 0], 0.02, 0.016, 'base');
  s.spin('dark', [[0.27, -0.06], [0.13, -0.1]], 20).spin('base', [[0.05, -0.18], [0.3, -0.175]], 16).spin('base', [[0.3, -0.175], [0.27, -0.06]], 20);
});

const rim = (s: Shop, x0: number, x1: number, seg: number): void => {
  const r = IDLER.r;
  s.spin('steel', [[r - 0.036, x0], [r, x0], [r, x1 - 0.008], [r - 0.008, x1], [r - 0.036, x1], [r - 0.036, x0]], seg);
};
const castIdler = (): PartGeo => part((s) => {
  rim(s, 0.045, 0.115, 26);
  rim(s, -0.115, -0.045, 18);
  s.spokes(7, () => {
    for (const k of [1, -1]) s.block('base', [0.08, 0.2, k * 0.027], [0.05, 0.22, 0.016], 'XxZz', { X: 0.6 });
  });
  s.spokes(7, () => { s.block('base', [-0.08, 0.2, 0], [0.05, 0.22, 0.05], 'XxZz'); }, Math.PI / 7);
  s.spin('base', [[0.1, -0.1], [0.115, -0.03], [0.115, 0.09], [0.095, 0.115], [0.085, 0.125], [0.06, 0.15], [0, 0.158]], 18);
  s.spokes(8, () => { s.stud([0.106, 0.102, 0], [1, 0, 0], 0.012, 0.012, 'base'); });
});
const tubeIdler = (): PartGeo => part((s) => {
  const r = IDLER.r;
  for (const x of [0.085, -0.085]) s.spin('steel', [[r - 0.04, x - 0.012], [r - 0.012, x - 0.03], [r, x - 0.01], [r, x + 0.014], [r - 0.012, x + 0.03], [r - 0.04, x + 0.012], [r - 0.04, x - 0.012]], x > 0 ? 28 : 18);
  s.spokes(7, () => { s.rod('base', [0.075, 0.07, 0], [0.085, r - 0.03, 0], 0.028, 7).rod('base', [-0.06, 0.07, 0], [-0.085, r - 0.03, 0], 0.026, 5); });
  s.spin('base', [[0.09, -0.1], [0.1, 0.0], [0.1, 0.105], [0.082, 0.115], [0.07, 0.15], [0.03, 0.166], [0, 0.166]], 18);
  s.spokes(8, () => { s.stud([0.108, 0.088, 0], [1, 0, 0], 0.011, 0.012, 'base'); });
});

export function pz4Suspension(s: Shop): void {
  for (const [i, z] of BOGIES.entries()) s.at([0.98, 0.52, z], () => {
    s.slab('base', [0, 0.06, 0], [0.16, 0.2, 0.2], 0.03).spin('base', [[0.1, 0.07], [0.1, 0.11], [0.06, 0.13], [0, 0.13]], 14);
    for (let n = 0; n < 4; n++) s.block('dark', [0.03, 0.1 + n * 0.018, n * 0.02 * (i % 2 ? 1 : -1)], [0.07, 0.014, 0.46 - n * 0.07], 'XYyZz');
    s.extrude('hull', 'base', [[-0.3, 0.09], [-0.2, 0.09], [-0.225, 0.2], [-0.275, 0.2]], 0.09, [-0.06, 0, 0], [0, HALF, 0], 0);
  });
  s.spin('base', [[0.3, 0], [0.29, 0.07], [0.2, 0.12], [0, 0.12]], 22, [0.9, DRIVE.y, DRIVE.z]);
  s.spin('cast', [[0.12, -0.02], [0.11, 0.06], [0.085, 0.1], [0.085, 0.2], [0, 0.21]], 16, [0.88, IDLER.y, IDLER.z]);
  s.slab('cast', [0.93, IDLER.y, IDLER.z + 0.12], [0.08, 0.2, 0.32], 0.02);
  for (const z of ROLLERS) s.slab('base', [0.98, ROLL + 0.02, z], [0.18, 0.07, 0.08], 0.015);
}

export const pz4Running = (tubes = false): RunningGear => ({
  roadWheels: row(8, 1.76, 0.503, 0.297, 0.235), wheelGeo: roadWheel(19),
  rollers: ROLLERS.map((z) => ({ y: ROLL, z, r: 0.12 })), rollerGeo: roller(),
  arms: [0.21, -0.21].map((dz) => ({ spots: BOGIES.map((z) => ({ y: 0.297, z: z + Math.sign(dz) * 0.2515, r: 0.235, dx: -0.2 })), geo: swingArm([0.17, -dz], 0.08, 0.085, 0.06), from: [0.17, -dz] as [number, number] })),
  sprocket: DRIVE, sprocketGeo: drive(),
  idler: IDLER, idlerGeo: tubes ? tubeIdler() : castIdler(),
  linkGeo: part((s) => { pz4Link(s); }), linkPitch: PITCH, linkOffset: 0.026, sag: 0.05,
});
