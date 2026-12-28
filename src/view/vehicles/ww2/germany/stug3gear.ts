import type { PartGeo, RunningGear } from '../../kit.ts';
import { piercedDisc } from '../disc.ts';
import { part, row, swingArm, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, WHEEL = 0.26, PITCH = 0.12;
export const DRIVE = { y: 0.714, z: 2.22, r: 0.375 }, IDLER = { y: 0.782, z: -2.08, r: 0.375 }, ROLLERS = [1.314, 0.046, -1.011];

export function stugLink(s: Shop, w: number, horn: boolean): void {
  const t = 0.028;
  for (const z of [-0.04, 0.036]) s.block('track', [0, 0, z], [w, t, 0.026], 'XxYyZz', { Y: 0.4, y: 0.5 });
  s.block('track', [0, -t * 0.9, 0.036], [w * 0.96, t * 0.9, 0.014], 'yZz', { y: 0.7 });
  for (const [x, b] of [[-0.46, 0.03], [0, 0.15], [0.46, 0.03]] as const) s.block('track', [x * w, 0, 0], [b, t, 0.06], 'XxYy');
  for (const k of [1, -1]) s.block('steel', [k * (w / 2 + 0.008), 0, 0.055], [0.024, 0.024, 0.03], k > 0 ? 'XYZ' : 'xYZ');
  if (horn) s.block('track', [0, t / 2 + 0.042, 0], [0.05, 0.085, 0.05], 'XxZzY', { Y: 0.35 });
}

export const stugWheel = (): PartGeo => part((s) => {
  const ri = WHEEL - 0.055;
  s.spin('rubber', [[ri, 0.045], [WHEEL, 0.045], [WHEEL, 0.13], [WHEEL - 0.01, 0.14], [ri, 0.14]], 24);
  s.spin('base', [[ri + 0.001, 0.136], [ri - 0.012, 0.14], [ri - 0.014, 0.118], [ri - 0.026, 0.116], [ri - 0.03, 0.088]], 24).spin('dark', [[ri, 0.05], [0.05, 0.05]], 12);
  piercedDisc(s, 0.09, ri - 0.028, 0.05, [[6, 0.125, 0.027, 0], [6, 0.137, 0.011, Math.PI / 6]], 4);
  s.spin('base', [[0.094, 0.09], [0.092, 0.104], [0.066, 0.106], [0.062, 0.14], [0.05, 0.158], [0.026, 0.168], [0, 0.17]], 18);
  s.spokes(6, () => { s.stud([0.104, 0.079, 0], [1, 0, 0], 0.01, 0.01, 'base'); });
  s.spin('rubber', [[ri, -0.14], [WHEEL, -0.14], [WHEEL, -0.045], [ri, -0.045]], 18).spin('base', [[0.04, -0.09], [ri, -0.135]], 12).spin('base', [[ri, -0.05], [0.07, -0.07]], 12).spin('dark', [[0.07, -0.07], [0.07, 0.05]], 9);
});

const sprocket = (): PartGeo => part((s) => {
  for (const x of [0.155, -0.155]) teeth(s, 'steel', 21, 0.364, 0.431, 0.032, x, 0.325);
  const cut = (i: number): [number, number][] => [[0.325, -0.1], [0.335, 0], [0.325, 0.1], [0.3, 0.125], [0.225, 0.082], [0.215, 0], [0.225, -0.082], [0.3, -0.125]].map(([r, q]): [number, number] => {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
    return [r * c - q * d, r * d + q * c];
  }).reverse() as [number, number][];
  s.spin('base', [[0.33, 0.16], [0.352, 0.176], [0.352, 0.184], [0.346, 0.186]], 30).spin('base', [[0.33, -0.16], [0.32, 0.16]].reverse() as [number, number][], 24);
  piercedDisc(s, 0.18, 0.348, 0.15, [], 28, Array.from({ length: 6 }, (_, i) => cut(i)));
  s.spin('base', [[0.21, 0.18], [0.206, 0.2], [0.17, 0.205], [0.165, 0.19]], 28).spin('base', [[0.165, 0.19], [0.13, 0.196], [0.125, 0.232], [0.1, 0.246], [0, 0.25]], 24);
  s.spokes(20, () => { s.stud([0.202, 0.188, 0], [1, 0, 0], 0.011, 0.01, 'base'); }).spokes(6, () => { s.stud([0.244, 0.09, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
  s.spin('dark', [[0.32, -0.13], [0.05, -0.13]], 18).spin('base', [[0.04, -0.17], [0.34, -0.175]], 20);
});

const idler = (r: number): PartGeo => part((s) => {
  for (const [a, b] of [[0.05, 0.112], [-0.112, -0.05]] as const) s.spin('steel', [[r - 0.022, a], [r, a], [r, b], [r - 0.022, b]], 26);
  s.spin('base', [[r - 0.022, 0.05], [r - 0.05, 0.012], [r - 0.05, -0.012], [r - 0.022, -0.05]], 26).spin('base', [[r - 0.022, -0.112], [r - 0.03, -0.04], [r - 0.03, 0.04], [r - 0.022, 0.112]].reverse() as [number, number][], 26);
  s.spokes(8, () => {
    s.extrude('hull', 'base', [[-0.038, 0.09], [0.038, 0.09], [0.014, r - 0.04], [-0.014, r - 0.04]], 0.028, [0.0, 0, 0], [0, HALF, 0], 0);
    s.extrude('hull', 'base', [[0.026, 0.09], [0.07, 0.09], [0.034, r - 0.05], [0.026, r - 0.05]], 0.016, [0, 0, 0.008], [0, 0, 0], 0);
  });
  s.spin('base', [[0.1, -0.09], [0.112, -0.05], [0.112, 0.06], [0.106, 0.1], [0.098, 0.108], [0.03, 0.112], [0, 0.112]], 22);
  s.spokes(6, () => { s.bolt([0.106, 0.07, 0], [1, 0, 0], 0.015, 0.018, 'base'); });
});

const roller = (r: number): PartGeo => part((s) => {
  for (const [a, b] of [[0.035, 0.11], [-0.11, -0.035]] as const) s.spin('rubber', [[r - 0.028, a], [r, a], [r, b], [r - 0.028, b]], 18);
  s.spin('base', [[r - 0.028, 0.106], [r - 0.036, 0.075], [0.055, 0.07], [0.052, 0.1], [0.03, 0.112], [0, 0.113]], 18).spin('base', [[0.03, -0.09], [r - 0.028, -0.1]], 12);
  s.spokes(6, () => { s.block('base', [0.082, 0.09, 0], [0.024, 0.08, 0.02], 'XZz'); });
});

export const stugRunning = (wheel: PartGeo): RunningGear => ({
  roadWheels: row(6, 1.435, 0.574, 0.322, WHEEL), wheelGeo: wheel,
  rollers: ROLLERS.map((z) => ({ y: 1.01, z, r: 0.155 })), rollerGeo: roller(0.155),
  arms: [{ spots: row(6, 1.435, 0.574, 0.322, WHEEL, -0.19), geo: swingArm([0.13, 0.3], 0.08, 0.085, 0.06), from: [0.13, 0.3] }],
  sprocket: DRIVE, sprocketGeo: sprocket(), idler: IDLER, idlerGeo: idler(IDLER.r),
  linkGeo: part((s) => { stugLink(s, 0.4, true); }), linkPitch: PITCH, linkOffset: 0.026, sag: 0.04,
});
