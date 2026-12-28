import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { part, swingArm, teeth } from '../running.ts';

const PITCH = 0.1524, WIDE = 0.584, AXLE = 0.39, R = 0.33;
export const M26_WHEELS = [2.027, 1.122, 0.375, -0.372, -1.12, -1.868], M26_ROLLERS = [1.43, 0.69, -0.065, -0.805, -1.545];
export const M26_IDLER = { y: 0.815, z: 2.515 }, M26_DRIVE = { y: 0.665, z: -2.575 }, M26_ARM: [number, number] = [0.13, 0.34];

const wheel = (r: number): PartGeo => part((s) => {
  const t = r - 0.048;
  s.spin('rubber', [[t, 0.05], [r, 0.05], [r, 0.156], [r - 0.01, 0.166], [t, 0.166]], 24);
  s.spin('base', [[t, 0.164], [t - 0.012, 0.17], [t - 0.03, 0.152], [t - 0.052, 0.082], [0.165, 0.05], [0.098, 0.044], [0.086, 0.115], [0.062, 0.152], [0, 0.166]], 22);
  s.spokes(10, () => { s.stud([0.044, 0.13, 0], [1, 0, 0], 0.018, 0.024, 'base'); });
  s.spin('rubber', [[t, -0.166], [r, -0.16], [r, -0.05], [t, -0.05]], 14).spin('base', [[t, -0.052], [0.09, -0.07]], 12);
  s.spin('base', [[0.04, 0.03], [t, 0.052]], 10).spin('base', [[0.04, -0.12], [t, -0.162]], 10);
  s.spin('dark', [[0.09, -0.08], [0.09, 0.035]], 8);
});

const drive = (): PartGeo => part((s) => {
  for (const x of [0.262, -0.262]) teeth(s, 'steel', 13, 0.286, 0.35, 0.034, x, 0.2);
  s.spin('base', [[0.286, 0.281], [0.28, 0.288], [0.212, 0.288], [0.205, 0.27], [0.196, 0.2], [0.15, 0.15], [0.07, 0.142], [0.064, 0.175], [0.045, 0.19], [0, 0.192]], 26);
  s.spokes(13, () => { s.stud([0.287, 0.25, 0], [1, 0, 0], 0.014, 0.012, 'base'); });
  s.spokes(6, () => { s.stud([0.154, 0.128, 0], [1, 0.3, 0], 0.03, 0.004, 'dark'); });
  s.spin('base', [[0.24, -0.25], [0.225, -0.1], [0.225, 0.1], [0.24, 0.25]], 18).spin('base', [[0.05, -0.26], [0.28, -0.281]], 14);
});

const roller = (r: number): PartGeo => part((s) => {
  s.spin('rubber', [[r - 0.03, 0.045], [r, 0.045], [r, 0.13], [r - 0.03, 0.134]], 16).spin('base', [[r - 0.03, 0.133], [r - 0.038, 0.12], [0.075, 0.085], [0.06, 0.09], [0.052, 0.125], [0, 0.135]], 14);
  s.spokes(6, () => { s.stud([0.086, 0.086, 0], [1, 0, 0], 0.01, 0.01, 'base'); });
  s.spin('rubber', [[r - 0.03, -0.134], [r, -0.13], [r, -0.045], [r - 0.03, -0.045]], 12).spin('base', [[r - 0.03, -0.045], [0.05, -0.05]], 10).spin('base', [[0.03, 0.06], [r - 0.028, 0.048]], 10);
  s.spin('dark', [[0.05, -0.06], [0.05, 0.06]], 8);
});

const shoe = (): PartGeo => part((s) => {
  const t = 0.036, foot = { y: 0.6 };
  for (const k of [1, -1]) {
    const out = k > 0 ? 'X' : 'x';
    s.block('track', [k * 0.143, 0, 0], [0.232, t, PITCH * 0.95], k > 0 ? 'XYyZz' : 'xYyZz', { Y: 0.3 });
    s.block('track', [k * 0.146, -0.03, 0], [0.24, 0.026, 0.028], 'yZz', foot, [0, k * 0.46, 0]);
    s.block('steel', [k * (WIDE / 2 - 0.016), 0, PITCH / 2], [0.032, 0.05, 0.118], `${out}YyZz`, { [out]: 0.5 });
  }
  s.block('steel', [0, -0.004, PITCH / 2], [0.05, 0.052, 0.1], 'yZz', { y: 0.5 });
  s.extrude('hull', 'track', [[-0.05, 0], [0.05, 0], [0.034, 0.09], [-0.034, 0.09]], 0.026, [-0.013, t / 2, PITCH / 2], [0, Math.PI / 2, 0], 0);
});

const spots = (list: number[], y: number, r: number, dx?: number): WheelSpot[] => list.map((z) => ({ y, z, r, dx }));
export const m26Gear = (): RunningGear => ({
  roadWheels: spots(M26_WHEELS, AXLE, R), wheelGeo: wheel(R),
  idler: { ...M26_IDLER, r: 0.32 }, idlerGeo: wheel(0.32),
  sprocket: { ...M26_DRIVE, r: 0.289 }, sprocketGeo: drive(),
  rollers: spots(M26_ROLLERS, 1.007, 0.15), rollerGeo: roller(0.15),
  arms: [{ spots: spots(M26_WHEELS, AXLE, R, -0.27), geo: swingArm(M26_ARM, 0.08, 0.12, 0.085), from: M26_ARM }],
  linkGeo: shoe(), linkPitch: PITCH, linkOffset: 0.026, sag: 0.05, grip: 0.0762,
});
