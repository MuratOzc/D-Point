import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { innerDisc, part, teeth } from '../running.ts';
import { cast, ringWithWindows, type Link } from './pz5gear.ts';

export const TIGER_LINK: Link = { w: 0.725, pitch: 0.13, horns: [0.172, -0.0975], webs: [-0.32, -0.13, 0.03, 0.29] };
const R = 0.4, AXLE = 0.462;

const wheel = (): PartGeo => part((s) => {
  const ri = R - 0.05, h = 0.043;
  s.spin('rubber', [[ri, -h], [R, -h], [R, h - 0.012], [R - 0.012, h], [ri, h]], 26);
  s.spin('base', [[ri + 0.002, h - 0.003], [ri - 0.014, h - 0.002], [ri - 0.024, h - 0.018], [0.2, h - 0.034], [0.135, h - 0.04], [0.13, h - 0.026], [0.118, h - 0.026], [0.114, h - 0.066], [0.066, h - 0.066], [0.062, h - 0.038], [0, h - 0.034]], 26);
  s.spin('base', [[0.03, -h + 0.006], [ri, -h + 0.002]], 13);
  s.spokes(6, () => { s.bolt([h - 0.067, 0.09, 0], [1, 0, 0], 0.018, 0.024, 'base'); });
});

const drive = (): PartGeo => part((s) => {
  s.at([0.245, 0, 0], () => { s.add('hull', 'base', ringWithWindows(0.375, 10, 0.15, 0.315, 0.8, 0.04, { n: 20, tip: 0.424 })); });
  teeth(s, 'steel', 20, 0.375, 0.424, 0.04, -0.265);
  s.spin('base', [[0.325, -0.245], [0.325, 0.245]], 20).spin('base', [[0.03, -0.23], [0.325, -0.245]], 16).spin('dark', [[0.325, 0.14], [0.03, 0.12]], 18);
  s.spin('base', [[0.13, 0.24], [0.13, 0.31], [0.12, 0.32], [0.05, 0.322], [0.045, 0.34], [0, 0.342]], 22);
  s.spokes(5, () => { s.bolt([0.32, 0.088, 0], [1, 0, 0], 0.025, 0.022, 'base'); });
  s.spokes(20, () => { s.stud([0.284, 0.345, 0], [1, 0, 0], 0.012, 0.011, 'base'); });
});

const idler = (): PartGeo => part((s) => {
  for (const [a, b] of [[0.215, 0.3], [-0.3, -0.215]] as const) s.spin('base', [[0.27, a], [0.31, a], [0.31, b], [0.27, b], [0.27, a]], 28);
  s.spin('base', [[0.26, -0.05], [0.31, -0.05], [0.31, 0.12], [0.26, 0.12], [0.26, -0.05]], 20);
  s.spokes(8, () => { s.block('base', [0.24, 0.215, 0], [0.07, 0.13, 0.024], 'XZz').block('base', [-0.1, 0.18, 0], [0.24, 0.2, 0.028], 'XxZz'); });
  s.spin('base', [[0.05, -0.3], [0.13, -0.28], [0.155, 0.28], [0.15, 0.318], [0.14, 0.326], [0, 0.328]], 24);
  s.spokes(8, () => { s.stud([0.326, 0.122, 0], [1, 0, 0], 0.014, 0.013, 'base'); });
});

export function tigerGear(): RunningGear {
  const z = (i: number) => 1.78 - i * 0.515, spots = (from: number, dx: number): WheelSpot[] => [0, 2, 4, 6].map((i) => ({ y: AXLE, z: z(i + from), r: R, dx }));
  return {
    roadWheels: [...spots(0, 0.24), ...spots(1, 0.105)], wheelGeo: wheel(),
    extra: [{ spots: [...spots(0, -0.03), ...spots(1, -0.03), ...spots(0, -0.24), ...spots(1, -0.165)], geo: innerDisc(R, 0.075), sprung: true }],
    sprocket: { y: 0.73, z: 2.47, r: 0.388 }, sprocketGeo: drive(),
    idler: { y: 0.59, z: -2.49, r: 0.31 }, idlerGeo: idler(),
    linkGeo: part((s) => { cast(s, false, TIGER_LINK); }), linkPitch: TIGER_LINK.pitch, linkOffset: 0.026, sag: 0.24,
  };
}
