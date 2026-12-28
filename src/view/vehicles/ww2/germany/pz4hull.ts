import type { V3 } from '../../../../core/types/ids.ts';
import { PZ4_GRILLES, PZ4_HULL, pz4Front, pz4Glacis, pz4Half, pz4Rear } from '../../../../content/ww2/germany/pz4hull.ts';
import { kugelblende, linkRack } from '../german.ts';
import type { Shop } from '../shop.ts';
import { pz4Link, pz4Suspension } from './pz4gear.ts';

export const PZ4_FENDER = 1.24;
const HALF = Math.PI / 2, FENDER = PZ4_FENDER, IN = 0.93, OUT = 1.46;
const { floor: F, wide: W, foot, roof: ROOF, ledge, tail, flare, brow, fire, rear, dash, nose, chin, shelf } = PZ4_HULL;
const LEAN = Math.atan(0.1765), DIP = Math.atan((F - nose.y) / (nose.z - dash)), BOWL = Math.atan((nose.z - chin.z) / (nose.y - chin.y)), RAKE = Math.atan(0.24);

const flat = (s: Shop, mat: 'paint' | 'cast', pts: [number, number][], h: number, c: V3): void => { s.extrude(s.g, mat, pts, h, [c[0], c[1] + h, c[2]], [HALF, 0, 0], 0); };
const rounded = (w: number, l: number, r: number): [number, number][] => ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([x, z], i) => [0, 1, 2].map((k): [number, number] => {
  const a = (i + k / 2) * HALF;
  return [x * (w / 2 - r) + Math.cos(a) * r, z * (l / 2 - r) + Math.sin(a) * r];
}));
export const rackLink = (s: Shop) => (): void => { pz4Link(s, true); };

export function pz4Bow(s: Shop): void {
  s.at([0, pz4Glacis(2.2), 2.2], [DIP, 0, 0], () => {
    s.both(() => {
      flat(s, 'paint', rounded(0.38, 0.66, 0.07), 0.008, [0.67, 0, 0.02]);
      s.slab('cast', [0.67, 0.02, 0.34], [0.2, 0.04, 0.12], 0.012).bolts([0.6, 0.04, 0.315], [0.74, 0.04, 0.315], 3, [0, 1, 0], 0.013).bolts([0.6, 0.04, 0.365], [0.74, 0.04, 0.365], 3, [0, 1, 0], 0.013);
      s.at([0.67, 0.006, -0.19], [0, 0, 0], () => { s.turn('cast', [[0.07, 0], [0.068, 0.04], [0.045, 0.07], [0, 0.08]], 12).slab('cast', [0, 0.03, -0.05], [0.13, 0.06, 0.08], 0.02); }, [1, 1, 1.25]);
    });
    flat(s, 'paint', rounded(0.72, 0.68, 0.06), 0.008, [-0.06, 0, 0.02]);
    for (const [x, z] of [[-0.36, -0.12], [0.36, -0.12], [0, 0.12]] as const) s.slab('cast', [x, 0.03, z], [0.05, 0.06, 0.014], 0.005).slab('cast', [x, 0.008, z + 0.02], [0.06, 0.012, 0.05], 0.004);
    s.bolts([-0.36, 0.008, 0.33], [0.24, 0.008, 0.33], 5, [0, 1, 0], 0.012);
  });
  s.weld([-0.9, nose.y, nose.z + 0.003], [0.9, nose.y, nose.z + 0.003], 0.012).weld([-0.95, F + 0.003, dash + 0.004], [0.95, F + 0.003, dash + 0.004], 0.011);
  s.both(() => {
    s.extrude('hull', 'paint', [[-1.95, 0.41], [-2.32, 0.385], [-2.58, 0.505], [-2.68, 0.9], [-2.67, 0.95], [-2.62, 0.98], [-1.95, 1.19]], 0.035, [0.895, 0, 0], [0, HALF, 0], 0);
    s.at([0.75, 0.78, chin.z + (0.78 - chin.y) * Math.tan(BOWL)], [BOWL, 0, 0], () => {
      s.slab('cast', [0, 0, 0.014], [0.29, 0.2, 0.036], 0.012);
      for (const x of [-0.062, 0.062]) s.extrude('hull', 'cast', [[-0.02, 0.085], [-0.05, 0.08], [-0.17, -0.02], [-0.17, -0.07], [-0.13, -0.085], [-0.02, -0.06]], 0.034, [x - 0.017, 0, 0], [0, HALF, 0], 0).extrude('hull', 'cast', x > 0 ? [[0, -0.05], [0.055, 0.085], [0, 0.085]] : [[0, -0.05], [0, 0.085], [-0.055, 0.085]], 0.05, [x, 0, 0.02], [0, 0, 0], 0);
      s.rod('steel', [-0.1, -0.045, 0.135], [0.1, -0.045, 0.135], 0.018, 7);
      for (const x of [-0.122, 0.122]) for (const y of [-0.07, 0, 0.07]) s.bolt([x, y, 0.032], [0, 0, 1], 0.017, 0.015, 'cast');
    });
  });
}

export function pz4Superstructure(s: Shop): void {
  s.at([0.37, 1.4, pz4Front(1.4)], [-LEAN, 0, 0], () => {
    s.slab('dark', [0, 0.02, 0.003], [0.5, 0.21, 0.01]).slab('cast', [0, 0.135, 0.02], [0.52, 0.03, 0.06], 0.01);
    s.slab('cast', [0, -0.028, 0.055], [0.49, 0.145, 0.13], 0.036).slab('dark', [0, 0.012, 0.121], [0.24, 0.014, 0.004]);
    for (const x of [-0.255, 0.255]) s.slab('cast', [x, 0.02, 0.02], [0.02, 0.23, 0.05], 0.006);
  });
  s.at([-0.58, 1.415, pz4Front(1.415)], () => {
    kugelblende(s, [0, 0, 0], HALF - LEAN, 0.135);
    s.slab('dark', [0, 0.02, 0.148], [0.1, 0.08, 0.02], [-LEAN, 0, 0], 0.005).rod('dark', [0, 0.02, 0.14], [0, 0.03, 0.25], 0.02, 9).rod('steel', [0, 0.03, 0.25], [0, 0.034, 0.31], 0.012, 7);
  });
  const bw = pz4Half(pz4Front(brow)), slope = (ROOF - brow) / (pz4Front(brow) - flare), at = (z: number) => ROOF - (z - flare) * slope;
  s.weld([-bw, brow, pz4Front(brow) + 0.004], [bw, brow, pz4Front(brow) + 0.004], 0.011);
  s.both((k) => {
    s.weld([PZ4_HULL.front, F, dash], [bw, brow, pz4Front(brow)], 0.012).weld([W, F, flare], [W, ROOF, flare], 0.009).weld([bw, brow, pz4Front(brow)], [W, ROOF, flare], 0.01).weld([W, ROOF, flare], [W, ROOF, rear], 0.01);
    s.at([k > 0 ? 0.58 : 0.6, at(k > 0 ? 1.2 : 1.12), k > 0 ? 1.2 : 1.12], [Math.atan(slope), 0, 0], () => {
      s.slab('paint', [0, 0.012, 0], [0.5, 0.026, 0.5], 0.01).turn('paint', [[0.05, 0.02], [0.05, 0.036], [0, 0.04]], 10, [0.12, 0, -0.12]).handle([-0.18, 0.024, -0.08], [-0.18, 0.024, 0.08], [0, 1, 0], 0.03);
      for (const x of [-0.16, 0.16]) s.rod('paint', [x - 0.05, 0.03, 0.262], [x + 0.05, 0.03, 0.262], 0.022, 7).slab('paint', [x, 0.03, 0.19], [0.045, 0.014, 0.15]);
    });
    s.eye([1.1, at(1.0) - 0.005, 1.0], [0, 0.3, 0], 0.035, 0.011);
  });
}

export function pz4Fenders(s: Shop): void {
  s.both((k) => {
    s.slab('paint', [(0.9 + OUT) / 2, FENDER - 0.006, -0.035], [OUT - 0.9, 0.012, 4.93]).slab('paint', [OUT - 0.017, FENDER - 0.034, -0.035], [0.034, 0.066, 4.93], 0.004);
    const sheet = (z0: number, y0: number, z1: number, y1: number) => { s.leaf('paint', z1 > z0 ? [[IN, y0, z0], [IN, y1, z1], [OUT, y1, z1], [OUT, y0, z0]] : [[OUT, y0, z0], [OUT, y1, z1], [IN, y1, z1], [IN, y0, z0]], 0.034, 0.012); };
    const rod = (y: number, z: number) => {
      s.rod('paint', [IN, y, z], [OUT, y, z], 0.014, 7);
      for (const x of [1.02, 1.37]) s.rod('paint', [x - 0.045, y, z], [x + 0.045, y, z], 0.026, 7);
    };
    sheet(2.43, FENDER, 2.67, 1.172);
    sheet(2.68, 1.165, 2.87, 0.86);
    sheet(-2.5, FENDER, -2.56, FENDER - 0.012);
    sheet(-2.565, 1.222, -3.035, 0.915);
    rod(1.176, 2.677);
    rod(FENDER - 0.004, -2.565);
    s.path('steel', [[1.3, 1.1, 2.4], [1.3, 1.03, 2.66], [1.3, 0.98, 2.77]], 0.017, 5);
    if (k > 0) s.at([1.2, FENDER, 2.16], () => {
      s.turn('paint', [[0.045, 0], [0.024, 0.03], [0.02, 0.12]], 9).lamp([0, 0.2, 0.02], 0.088, [0, 0, 0], 'paint', true);
      s.path('dark', [[0, 0.17, -0.06], [-0.04, 0.05, -0.12], [-0.2, 0.02, -0.24]], 0.007, 5);
    });
    pz4Suspension(s);
  });
}

function grille(s: Shop, g: { x: number; z: number; w: number; l: number }): void {
  s.at([g.x, ROOF, g.z], () => {
    s.slab('dark', [0, 0.004, 0], [g.w - 0.03, 0.006, g.l - 0.03]);
    for (const k of [1, -1]) s.slab('paint', [0, 0.012, k * (g.l / 2 - 0.01)], [g.w - 0.05, 0.026, 0.024], 0.006).slab('paint', [k * (g.w / 2 - 0.01), 0.012, 0], [0.024, 0.026, g.l - 0.05], 0.006);
    const n = Math.round(g.l / 0.135), step = (g.l - 0.05) / n;
    for (let i = 0; i < n; i++) s.block('paint', [0, 0.009, -g.l / 2 + 0.025 + step * (i + 0.5)], [g.w - 0.04, 0.014, step * 0.6], 'YZz', { Y: 0.1 });
    for (let i = 1; i < n; i++) s.block('paint', [0, 0.007, -g.l / 2 + 0.025 + step * i], [g.w - 0.04, 0.01, 0.01], 'YZz');
    s.block('paint', [0, 0.008, 0], [0.018, 0.012, g.l - 0.04], 'XxY');
  });
}
export function pz4EngineDeck(s: Shop): void {
  grille(s, PZ4_GRILLES.left);
  grille(s, PZ4_GRILLES.right);
  s.weld([-W, ROOF + 0.001, fire], [W, ROOF + 0.001, fire], 0.008);
  const hinge = (x: number, z: number, yaw = 0) => { s.at([x, ROOF, z], [0, yaw, 0], () => { s.rod('cast', [-0.045, 0.022, 0], [0.045, 0.022, 0], 0.022, 7).slab('cast', [0, 0.012, 0], [0.06, 0.022, 0.13], 0.005); }); };
  for (const x of [0.75, -0.05, -0.85]) hinge(x, rear + 0.01);
  for (const z of [-1.4, -1.98]) hinge(-0.98, z, HALF);
  s.block('dark', [-0.05, ROOF + 0.001, (fire + rear) / 2], [0.008, 0.003, fire - rear], 'Y').block('dark', [0, ROOF + 0.001, rear + 0.01], [2 * W - 0.1, 0.003, 0.008], 'Y');
  s.handle([-0.25, ROOF, -1.98], [-0.45, ROOF, -1.98], [0, 1, 0], 0.045).handle([0.2, ROOF, -1.3], [0.2, ROOF, -1.12], [0, 1, 0], 0.045);
  s.turn('cast', [[0.075, 0], [0.072, 0.022], [0.04, 0.03], [0, 0.032]], 14, [0.98, ROOF, -1.18]);
  s.both(() => {
    s.weld([W, ROOF, rear], [W, tail, pz4Rear(tail)], 0.01).weld([W, ledge, fire], [W, ledge, pz4Rear(ledge)], 0.009);
    s.at([(foot + W) / 2, (F + ledge) / 2, (fire + pz4Rear(F)) / 2], [0, 0, -HALF - Math.atan((W - foot) / (ledge - F))], () => {
      s.slab('dark', [0, 0.004, 0.02], [0.22, 0.008, 1.24]);
      for (let i = 0; i < 5; i++) s.block('paint', [0, 0.02, -0.6 + i * 0.31], [0.28, 0.034, 0.022], 'YZz');
    });
    s.slab('paint', [W + 0.004, ROOF - 0.05, -1.62], [0.012, 0.06, 0.05], 0.003).slab('paint', [W + 0.004, ROOF - 0.05, -2.08], [0.012, 0.06, 0.05], 0.003);
  });
}

export function pz4RearEnd(s: Shop, o: { links?: boolean; heater?: boolean; pipes?: boolean } = {}): void {
  const z = pz4Rear;
  s.at([-0.25, 1.05, -2.655], () => {
    s.spin('rust', [[0, -0.52], [0.13, -0.515], [0.165, -0.49], [0.165, 0.49], [0.13, 0.515], [0, 0.52]], 22);
    for (const x of [-0.44, 0.02, 0.44]) s.spin('paint', [[0.167, x - 0.02], [0.174, x], [0.167, x + 0.02]], 20);
    for (const x of [-0.32, 0.32]) s.slab('paint', [x, -0.13, 0.05], [0.14, 0.13, 0.24], 0.02);
    if (o.pipes) for (const x of [0.2, 0.36]) s.rod('rust', [x, 0.02, -0.12], [x, 0.02, -0.36], 0.033, 10).lathe('hull', 'dark', [[0.026, 0], [0, 0.001]], [x, 0.02, -0.361], [0, Math.PI, 0], 9);
    else s.rod('rust', [0.12, 0.12, -0.04], [0.15, 0.25, -0.13], 0.052, 12).lathe('hull', 'dark', [[0.044, 0], [0, 0.001]], [0.1503, 0.2514, -0.131], [-HALF - 0.55, 0, 0], 11);
  });
  if (o.heater) s.at([0.56, 1.04, -2.6], () => {
    s.spin('rust', [[0, -0.2], [0.075, -0.19], [0.085, -0.17], [0.085, 0.17], [0.075, 0.19], [0, 0.2]], 14).rod('rust', [0.1, 0.06, 0], [0.1, 0.15, -0.03], 0.026, 8);
    for (const x of [-0.11, 0.11]) s.slab('paint', [x, -0.01, 0.06], [0.035, 0.18, 0.1]);
  });
  flat(s, 'cast', [[-1, 0.06], [1, 0.06], [1, -0.05], [0.92, -0.12], [-0.92, -0.12], [-1, -0.05]], 0.036, [0, shelf.y - 0.018, shelf.z]);
  for (const y of [0.45, 0.57]) flat(s, 'cast', [[-0.36, 0.06], [0.36, 0.06], [0.36, -0.05], [0.17, -0.15], [-0.17, -0.15], [-0.36, -0.05]], 0.034, [0, y, -2.39]);
  s.rod('steel', [0, 0.41, -2.495], [0, 0.65, -2.495], 0.022, 8).slab('cast', [0, 0.54, -2.4], [0.3, 0.22, 0.06], 0.012);
  s.slab('cast', [-0.22, 0.7, -2.42], [0.3, 0.12, 0.05], 0.012).slab('cast', [0.3, 0.68, -2.42], [0.12, 0.11, 0.05], 0.012);
  s.bolts([-0.8, 0.45, -2.372], [0.8, 0.45, -2.372], 9, [0, 0, -1], 0.014);
  s.both(() => {
    s.spin('cast', [[0, 0.56], [0.045, 0.56], [0.045, 0.61], [0.066, 0.612], [0.066, 0.65], [0.05, 0.655], [0.05, 0.69], [0.074, 0.695], [0.074, 0.745], [0.06, 0.75], [0.06, 0.78], [0.09, 0.79], [0.09, 0.94]], 14, [0, 0.63, -2.5]);
    s.slab('cast', [0.84, 0.63, -2.42], [0.16, 0.2, 0.14], 0.02);
    s.path('cast', [[0.95, 1.16, -2.46], [0.95, 1.19, -2.54], [0.95, 1.12, -2.6], [0.95, 1.02, -2.58], [0.95, 0.98, -2.5]], 0.026, 7, 0.4, 3).slab('cast', [0.92, 1.08, -2.47], [0.05, 0.26, 0.06], 0.01);
    s.weld([foot, F, z(F) - 0.004], [W, ledge, z(ledge) - 0.004], 0.011).weld([W, ledge, z(ledge) - 0.004], [W, tail, z(tail) - 0.004], 0.011);
    s.slab('paint', [1.24, 1.32, -2.46], [0.022, 0.19, 0.034], [0, 0, 0.75]);
  });
  s.slab('paint', [0, F, z(F) - 0.012], [2 * foot + 0.1, 0.034, 0.04], 0.006).weld([-W, tail + 0.002, z(tail) - 0.002], [W, tail + 0.002, z(tail) - 0.002], 0.011);
  s.at([0, 1.445, z(1.445)], [-HALF + RAKE, 0, 0], () => {
    if (o.links) {
      linkRack(s, [0.45, 0, 0], [0, 0, 0], 3, 0.122, rackLink(s));
      for (const y of [-0.12, 0.12]) s.slab('paint', [0.45, 0.065, y], [0.46, 0.014, 0.035]);
    }
    s.turn('cast', [[0.105, 0], [0.1, 0.02], [0.05, 0.026], [0.045, 0.04], [0, 0.044]], 18, [-0.45, 0, -0.03]).slab('cast', [-0.29, 0.016, -0.03], [0.09, 0.03, 0.1], 0.008);
    s.bolts([-1.08, 0.002, 0.16], [1.08, 0.002, 0.16], 8, [0, 1, 0], 0.012).bolts([-0.9, 0.002, -0.17], [0.9, 0.002, -0.17], 7, [0, 1, 0], 0.012);
    s.handle([-1.0, 0, 0.1], [-0.86, 0, -0.06], [0, 1, 0], 0.045, 0.012).handle([0.86, 0, -0.06], [1.0, 0, 0.1], [0, 1, 0], 0.045, 0.012);
  });
}
