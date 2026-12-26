import type { V3 } from '../../../../core/types/ids.ts';
import { PZ4_ENGINE, pz4Rear } from '../../../../content/ww2/germany/pz4.ts';
import type { RunningGear } from '../../kit.ts';
import { kugelblende, linkRack, mg34Barrel } from '../german.ts';
import { part, row, spareLink, sprocket, steelLink, swingArm, twinWheel, type LinkOptions } from '../running.ts';
import type { Shop } from '../shop.ts';
import { bucket } from '../stow.ts';

export const PZ4_LINK: LinkOptions = { w: 0.4, pitch: 0.12, horns: [0], hornH: 0.085, hornW: 0.05, bars: 'single', windows: [0.12, -0.12] };
export const PZ4_SPARE = { ...PZ4_LINK, w: 0.36, spare: true }, PZ4_FENDER = 1.2;
const HALF = Math.PI / 2, FENDER = PZ4_FENDER, OUT = 1.45, DRIVE = { y: 0.7, z: 2.3, r: 0.356 }, IDLER = { y: 0.6, z: -2.45, r: 0.31 };
const { wide: W, roof: ROOF, ledge, tail, foot } = PZ4_ENGINE;
const BOGIES = [1.509, 0.503, -0.503, -1.509], ROLLERS = [1.5, 0.52, -0.48, -1.48], LEAN = 0.175;

export function pz4Visor(s: Shop, c: V3): void {
  s.at(c, [-LEAN, 0, 0], () => {
    s.slab('cast', [0, 0, 0.03], [0.5, 0.22, 0.07], 0.02).slab('cast', [0, 0.04, 0.075], [0.42, 0.09, 0.06], 0.02).slab('lens', [0, -0.02, 0.07], [0.26, 0.016, 0.012]);
  });
}
export function pz4BowGun(s: Shop, c: V3): void {
  kugelblende(s, c, Math.PI / 2 - LEAN, 0.135);
  mg34Barrel(s, [c[0], c[1], c[2] + 0.13], [0, 0.03, 1], 0.36);
}
export function pz4GlacisHatches(s: Shop): void {
  s.both(() => { s.slab('paint', [0.52, 0.014, 0.02], [0.5, 0.028, 0.46], 0.012).turn('cast', [[0.09, 0.02], [0.085, 0.05], [0, 0.065]], 16, [0.52, 0, 0]); for (const x of [0.36, 0.68]) s.rod('paint', [x - 0.05, 0.03, -0.23], [x + 0.05, 0.03, -0.23], 0.02, 7); });
  s.slab('paint', [0, 0.012, 0], [0.34, 0.024, 0.5], 0.01).bolts([0, 0.024, -0.2], [0, 0.024, 0.2], 5, [0, 1, 0]);
}
export function pz4Suspension(s: Shop, driveZ: number): void {
  for (const [i, z] of BOGIES.entries()) s.at([0.98, 0.52, z], () => {
    s.slab('base', [0, 0.06, 0], [0.16, 0.2, 0.2], 0.03).spin('base', [[0.1, 0.07], [0.1, 0.11], [0.06, 0.13], [0, 0.13]], 16);
    for (let n = 0; n < 4; n++) s.slab('dark', [0.03, 0.1 + n * 0.018, n * 0.02 * (i % 2 ? 1 : -1)], [0.07, 0.014, 0.46 - n * 0.07]);
  });
  s.spin('cast', [[0.3, 0], [0.29, 0.07], [0.2, 0.12], [0, 0.12]], 24, [0.9, 0.72, driveZ]);
  for (const z of ROLLERS) s.slab('base', [0.98, 0.93, z], [0.18, 0.07, 0.08], 0.015);
}
export const pz4Running = (): RunningGear => ({
  roadWheels: row(8, 1.76, 0.503, 0.297, 0.235), wheelGeo: twinWheel(0.235, 0.09, 0.09, { hub: 0.075, tyre: 0.045, bolts: 6, ribs: 0, cap: 0.05, seg: 24 }),
  rollers: ROLLERS.map((z) => ({ y: 0.9, z, r: 0.12 })), rollerGeo: twinWheel(0.12, 0.08, 0.09, { hub: 0.05, tyre: 0.03, bolts: 0, cap: 0.025, seg: 18 }),
  arms: [0.21, -0.21].map((dz) => ({ spots: BOGIES.map((z) => ({ y: 0.297, z: z + Math.sign(dz) * 0.2515, r: 0.235, dx: -0.2 })), geo: swingArm([0.17, -dz], 0.08, 0.085, 0.06), from: [0.17, -dz] as [number, number] })),
  linkGeo: steelLink(PZ4_LINK), linkPitch: PZ4_LINK.pitch, linkOffset: 0.026, sag: 0.05,
});
export const pz4LateRunning = (): RunningGear => ({
  ...pz4Running(),
  rollerGeo: roller(0.12),
  sprocket: DRIVE, sprocketGeo: sprocket({ r: 0.345, tip: 0.412, n: 20, x: 0.155, w: 0.035, hub: 0.13, spokes: 8, bolts: 8, cap: 0.05, out: 0.18 }),
  idler: IDLER, idlerGeo: idler(IDLER.r),
});
const idler = (r: number) => part((s) => {
  for (const k of [1, -1]) s.spin('steel', k > 0 ? [[r - 0.03, 0.05], [r, 0.056], [r, 0.108], [r - 0.012, 0.116], [r - 0.034, 0.1], [r - 0.03, 0.05]] : [[r - 0.03, -0.1], [r - 0.012, -0.116], [r, -0.108], [r, -0.056], [r - 0.03, -0.05]], 20);
  s.spin('base', [[r - 0.03, -0.09], [r - 0.045, 0], [r - 0.03, 0.09]], 20).spin('base', [[r - 0.03, 0.05], [r - 0.052, 0], [r - 0.03, -0.05]], 20);
  s.spokes(8, () => { s.rod('base', [0.035, 0.06, 0], [0.012, r - 0.045, 0], 0.034, 6, 0.020); });
  s.spin('base', [[0.085, -0.08], [0.09, -0.02], [0.09, 0.05], [0.078, 0.1], [0.05, 0.12], [0, 0.125]], 14);
  s.spokes(6, () => { s.stud([0.1, 0.062, 0], [1, 0, 0], 0.012, 0.012, 'base'); });
});

const roller = (r: number) => part((s) => {
  for (const x of [0.045, -0.125]) s.spin('steel', [[r - 0.03, x], [r, x], [r, x + 0.08], [r - 0.022, x + 0.08], [r - 0.035, x + 0.05], [0.05, x + 0.045]], 14);
  s.spin('base', [[0.045, -0.1], [0.045, 0.11], [0.03, 0.14], [0, 0.14]], 10);
});

export function pz4TowHook(s: Shop): void {
  s.at([0.7, 0.77, 2.6], [-0.244, 0, 0], () => {
    s.slab('cast', [0, 0, 0.012], [0.26, 0.2, 0.03], 0.01);
    for (const x of [-0.065, 0.065]) s.extrude('hull', 'cast', [[-0.02, -0.085], [-0.13, -0.04], [-0.14, 0.03], [-0.02, 0.085]], 0.026, [x - 0.013, 0, 0], [0, HALF, 0], 0);
    s.rod('steel', [-0.1, -0.005, 0.1], [0.1, -0.005, 0.1], 0.02, 6).shackle([0, -0.03, 0.07], [0.25, 0, 0], 0.8);
    for (const x of [-0.105, 0.105]) for (const y of [-0.07, 0.07]) s.stud([x, y, 0.027], [0, 0, 1], 0.017, 0.014);
  });
}
export function pz4EngineHatch(s: Shop, k: 1 | -1): void {
  s.at([k > 0 ? 0.48 : 0.72, ROOF, -1.49], () => {
    s.slab('paint', [0, 0.014, 0], [0.56, 0.032, 0.86], 0.012).at([0, 0.034, 0], () => { s.louvres([0, 0, 0], 0.42, 0.7, 6, [0, 0, 0], 'paint', 0.55); });
    for (const z of [-0.28, 0.28]) s.rod('paint', [0.3, 0.026, z - 0.06], [0.3, 0.026, z + 0.06], 0.023, 8).slab('paint', [0.24, 0.032, z], [0.1, 0.014, 0.05]);
    s.handle([-0.25, 0.03, -0.09], [-0.25, 0.03, 0.09], [0, 1, 0], 0.032);
  });
  s.at([1.13, 1.296, -1.62], [0, 0, -HALF - 0.72], () => { s.louvres([0, 0.004, 0], 0.22, 1.5, 6, [0, 0, 0], 'paint', k * 0.5); });
}
export function pz4Fenders(s: Shop): void {
  s.both((k) => {
    s.slab('paint', [1.175, FENDER, 0.05], [0.55, 0.01, 4.9]).slab('paint', [OUT - 0.005, FENDER - 0.03, 0.05], [0.01, 0.07, 4.9]);
    for (let i = 0; i < 9; i++) s.block('paint', [1.35, FENDER + 0.008, 2.2 - i * 0.56], [0.19, 0.008, 0.022], 'YZz');
    s.guard('paint', [[2.42, FENDER + 0.012], [2.63, FENDER - 0.05], [2.75, FENDER - 0.2], [2.87, FENDER - 0.36]], 0.895, 1.46, 0.055);
    s.rod('paint', [0.92, FENDER + 0.014, 2.45], [1.44, FENDER + 0.014, 2.45], 0.011, 6);
    for (const x of [1.0, 1.36]) s.block('paint', [x, FENDER + 0.014, 2.45], [0.06, 0.014, 0.12], 'XxYzZ');
    s.path('steel', [[1.46, FENDER - 0.02, 2.36], [1.475, FENDER - 0.05, 2.44], [1.47, FENDER - 0.03, 2.54]], 0.006, 5);
    s.guard('paint', [[-2.38, FENDER + 0.012], [-2.7, FENDER - 0.05], [-2.88, FENDER - 0.16], [-3.04, FENDER - 0.26]], 0.895, 1.46, 0.055);
    s.rod('paint', [0.92, FENDER + 0.014, -2.42], [1.44, FENDER + 0.014, -2.42], 0.011, 6);
    s.at([1.13, FENDER, 2.2], () => {
      s.rod('paint', [0, 0, 0], [0, 0.08, 0], 0.018, 7).turn('paint', [[0.04, 0], [0.036, 0.012], [0, 0.014]], 10).lamp([0, 0.15, 0], 0.082, [0, 0, 0], 'paint', k < 0);
      s.path('dark', [[0, 0.1, -0.07], [-0.02, 0.03, -0.14], [-0.14, 0.012, -0.24]], 0.007, 5);
    });
    pz4Suspension(s, DRIVE.z);
  });
}
export function pz4RearEnd(s: Shop): void {
  const z = pz4Rear;
  s.at([-0.3, 0.95, -2.88], () => {
    s.spin('rust', [[0, -0.6], [0.14, -0.59], [0.175, -0.56], [0.175, 0.56], [0.14, 0.59], [0, 0.6]], 22);
    for (const x of [-0.46, 0.02, 0.5]) s.spin('paint', [[0.177, x - 0.022], [0.184, x], [0.177, x + 0.022]], 20).slab('paint', [x, -0.02, 0.12], [0.05, 0.3, 0.14]);
    s.path('rust', [[0.1, 0.1, -0.06], [0.1, 0.2, -0.1], [0.14, 0.29, -0.14], [0.16, 0.34, -0.2]], 0.052, 10, 0.4, 3).lathe('hull', 'dark', [[0.045, 0], [0, 0.001]], [0.163, 0.344, -0.206], [-2.2, 0, 0], 12);
    s.path('rust', [[-0.52, 0.1, 0.06], [-0.55, 0.2, 0.1], [-0.52, 0.24, 0.2]], 0.045, 8, 0.4, 3);
  });
  s.at([0.62, 1.0, -2.84], () => {
    s.spin('rust', [[0, -0.23], [0.075, -0.22], [0.09, -0.2], [0.09, 0.2], [0.075, 0.22], [0, 0.23]], 16);
    for (const x of [-0.12, 0.12]) s.spin('paint', [[0.092, x - 0.015], [0.097, x], [0.092, x + 0.015]], 14).slab('paint', [x, -0.01, 0.08], [0.035, 0.18, 0.09]);
    s.path('rust', [[0.17, 0.05, -0.02], [0.18, 0.13, -0.05], [0.18, 0.17, -0.1]], 0.026, 7, 0.4, 3);
  });
  s.both(() => {
    s.spin('cast', [[0.12, 0], [0.11, 0.06], [0.085, 0.1], [0.085, 0.2], [0, 0.21]], 18, [0.88, IDLER.y, IDLER.z]);
    s.rod('cast', [0.8, 0.66, -2.7], [0.98, 0.66, -2.78], 0.05, 10).rod('steel', [0.72, 0.66, -2.67], [0.8, 0.66, -2.7], 0.065, 6);
    s.shackle([0.55, 0.62, -2.67], [0, Math.PI, 0], 0.95).slab('cast', [0.55, 0.64, -2.65], [0.13, 0.18, 0.05]);
    s.weld([foot, 1.17, z(1.17) - 0.004], [W, ledge, z(ledge) - 0.004], 0.011).weld([W, ledge, z(ledge) - 0.004], [W, tail, z(tail) - 0.004], 0.011);
  });
  s.slab('cast', [0, 0.62, -2.68], [0.34, 0.14, 0.12], 0.02).slab('cast', [0, 0.665, -2.78], [0.24, 0.03, 0.14], 0.01).slab('cast', [0, 0.575, -2.78], [0.24, 0.03, 0.14], 0.01).rod('steel', [0, 0.54, -2.81], [0, 0.72, -2.81], 0.018, 7);
  s.weld([-W, tail + 0.002, z(tail) - 0.002], [W, tail + 0.002, z(tail) - 0.002], 0.011).weld([-foot, 1.172, z(1.17) - 0.004], [foot, 1.172, z(1.17) - 0.004], 0.009);
  const tilt = Math.atan(0.2553);
  s.at([0, 1.42, z(1.42)], [-HALF + tilt, 0, 0], () => {
    for (const x of [0.3, 0.72]) linkRack(s, [x, 0, 0.0], [0, 0, 0], 3, 0.125, () => { spareLink(s, PZ4_SPARE); });
    for (const y of [-0.13, 0.13]) s.slab('paint', [0.51, 0.07, y], [0.86, 0.014, 0.035]);
    s.turn('cast', [[0.12, 0], [0.115, 0.02], [0.05, 0.026], [0.045, 0.04], [0, 0.044]], 20, [-0.4, 0, 0.02]).bolts([-0.52, 0.004, 0.16], [-0.28, 0.004, 0.16], 3, [0, 1, 0], 0.012);
    s.bolts([-1.1, 0.002, 0.18], [1.1, 0.002, 0.18], 7, [0, 1, 0], 0.012);
    s.rod('steel', [-0.72, 0.04, -0.12], [-0.98, 0.04, 0.14], 0.013, 6).rod('steel', [-0.98, 0.04, 0.14], [-0.92, 0.04, 0.18], 0.013, 6);
  });
  s.lamp([1.0, 1.3, -2.79], 0.045, [0, Math.PI, 0], 'dark', true).lathe('hull', 'redlamp', [[0.04, 0.008], [0, 0.018]], [-1.05, 1.32, -2.78], [0, Math.PI, 0], 10).lathe('hull', 'base', [[0, -0.05], [0.045, -0.045], [0.05, 0], [0.045, 0.01]], [-1.05, 1.32, -2.78], [0, Math.PI, 0], 10);
  bucket(s, [-0.74, 0.5, -2.76], [0, 0.5, 0], 'dark');
}
