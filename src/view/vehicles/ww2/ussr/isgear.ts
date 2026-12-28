import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { part, swingArm, teeth } from '../running.ts';
import { castLink } from './kvgear.ts';

const PITCH = 0.162, AXLE = 0.337;
export const IS_WHEELS = [2.156, 1.274, 0.371, -0.527, -1.451, -2.203], IS_ROLLERS = [1.72, -0.08, -1.84];
export const IS_IDLER = { y: 0.8, z: 2.873 }, IS_DRIVE = { y: 0.73, z: -2.851 };

const wheel = (r: number): PartGeo => part((s) => {
  for (const [k, seg] of [[1, 22], [-1, 13]] as const) {
    const a = k > 0 ? 0.05 : -0.19, b = k > 0 ? 0.19 : -0.05;
    s.spin('dark', [[r - 0.03, a], [r, a], [r, b - 0.006]], seg).spin('base', [[r, b - 0.006], [r - 0.006, b], [r - 0.034, b], [r - 0.04, b - 0.04], [0.105, b - 0.062]], seg);
    s.spin('base', [[0.05, a + 0.03], [r - 0.03, a + 0.012]], 12);
  }
  s.spokes(6, () => {
    for (const q of [-0.2, 0.2]) s.at([0, 0, 0], [q, 0, 0], () => { s.block('base', [0.156, 0.172, 0], [0.05, 0.14, 0.026], 'XZz', { X: 0.4 }).block('base', [0.182, r - 0.018, 0], [0.024, 0.038, 0.04], 'XyZz'); });
  });
  s.spokes(6, () => { s.stud([0.137, 0.165, 0], [1, 0, 0], 0.022, 0.003, 'dark'); }, Math.PI / 6);
  s.spin('base', [[0.112, 0.125], [0.106, 0.186], [0.09, 0.196], [0.084, 0.186], [0.055, 0.186], [0.05, 0.198], [0, 0.2]], 20);
  s.spin('dark', [[0.085, -0.06], [0.085, 0.06]], 10);
});

const drive = (): PartGeo => part((s) => {
  for (const x of [0.17, -0.17]) teeth(s, 'steel', 14, 0.308, 0.385, 0.034, x, 0.235);
  s.spin('base', [[0.3, 0.186], [0.294, 0.2], [0.252, 0.204], [0.246, 0.16], [0.235, 0.135], [0.12, 0.128], [0.114, 0.185], [0.1, 0.2], [0.05, 0.205], [0.046, 0.215], [0, 0.216]], 30);
  s.spokes(14, () => { s.stud([0.202, 0.274, 0], [1, 0, 0], 0.014, 0.012, 'base'); });
  s.spokes(8, () => { s.stud([0.2, 0.082, 0], [1, 0, 0], 0.012, 0.012, 'base'); s.block('base', [0.142, 0.178, 0], [0.024, 0.1, 0.018], 'XZz'); });
  s.spin('base', [[0.25, -0.17], [0.235, -0.09], [0.235, 0.09], [0.25, 0.17]], 20).spin('base', [[0.01, -0.186], [0.28, -0.186]], 14);
});

const roller = (r: number): PartGeo => part((s) => {
  for (const [a, b, seg] of [[0.05, 0.14, 20], [-0.14, -0.05, 11]] as const) {
    s.spin('dark', [[r - 0.022, a], [r, a], [r, b - 0.005]], seg).spin('base', [[r, b - 0.005], [r - 0.005, b], [r - 0.028, b], [r - 0.032, b - 0.045], [0.08, b - 0.05]], seg);
    s.spin('base', [[0.03, a + 0.02], [r - 0.02, a + 0.01]], 10);
  }
  s.spokes(5, () => { s.block('base', [0.115, 0.118, 0], [0.036, 0.08, 0.022], 'XZz'); });
  s.spin('base', [[0.082, 0.09], [0.076, 0.14], [0.055, 0.156], [0, 0.158]], 16).spin('dark', [[0.06, -0.05], [0.06, 0.05]], 9);
});

const spots = (list: number[], y: number, r: number, dx?: number): WheelSpot[] => list.map((z) => ({ y, z, r, dx }));
export const isGear = (): RunningGear => ({
  roadWheels: spots(IS_WHEELS, AXLE, 0.275), wheelGeo: wheel(0.275),
  idler: { ...IS_IDLER, r: 0.275 }, idlerGeo: wheel(0.275),
  sprocket: { ...IS_DRIVE, r: 0.335 }, sprocketGeo: drive(),
  rollers: spots(IS_ROLLERS, 0.87, 0.18), rollerGeo: roller(0.18),
  arms: [{ spots: spots(IS_WHEELS, AXLE, 0.275, -0.3), geo: swingArm([0.19, 0.44], 0.1, 0.13, 0.1), from: [0.19, 0.44] }],
  linkGeo: castLink(0.65), linkPitch: PITCH, linkOffset: 0.026, sag: 0.05,
});
