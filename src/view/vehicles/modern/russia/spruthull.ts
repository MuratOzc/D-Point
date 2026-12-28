import type { V3 } from '../../../../core/types/ids.ts';
import { SPRUT } from '../../../../content/modern/russia/sprutsd.ts';
import type { Detailer } from '../detail.ts';
import { eye, hatch, headlamp, hinge, latch, scope, towEye } from '../fittings.ts';
import { ramp } from '../layout.ts';
import { pill } from './bmphull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], BACK: V3 = [0, 0, -1], OUT: V3 = [1, 0.03, 0.008];
const { deck: DECK, stern: STERN, sponson: LOW, side: SIDE, fold: FOLD, tip: TIP, keel: KEEL, belly: BELLY, tub: TUB } = SPRUT;
const ufp = ramp(TIP[0], TIP[1], DECK, SPRUT.brow), bow = ramp(TIP[0], TIP[1], KEEL[0], KEEL[1]);
export const flank = (y: number, z: number): number => SIDE[0] + ((FOLD - z) / (FOLD - STERN)) * (SIDE[1] - SIDE[0]) - (y - LOW) * 0.03;
const rear = (d: Detailer, x: number, y: number, f: () => void) => { d.stand([x, y, STERN], BACK, f, UP); };
const slope = (d: Detailer, x: number, z: number, f: () => void) => { d.stand([x, ufp.y(z), z], ufp.n, f); };
const wall = (d: Detailer, y: number, z: number, f: () => void) => { d.stand([flank(y, z), y, z], OUT, f, UP); };
const face = (w: number, h: number, r: number, n = 3) => pill(w, h, r, 0, n).reverse();

function front(d: Detailer): void {
  slope(d, 0, 3.53, () => {
    d.panel('paint', [[-1.34, 0, 0.17], [1.34, 0, 0.17], [1.18, 0, -0.05], [1.06, 0, -0.2], [-1.06, 0, -0.2], [-1.18, 0, -0.05]].map(([x, y, z]): V3 => [x, y, z]), 0.034, { ch: 0.008 });
    for (const x of [-0.98, -0.34, 0.34, 0.98]) d.block('paint', [x, 0.012, 0.17], [0.14, 0.03, 0.07], { ch: 0.008 }).rod('dark', [x - 0.05, 0.045, 0.16], [x + 0.05, 0.045, 0.16], 0.012, 6);
    for (const x of [-0.8, 0.8]) d.block('paint', [x, 0.02, 0.04], [0.14, 0.03, 0.03], { ch: 0.004 });
  });
  for (const x of [-0.17, 0.17]) slope(d, x, 2.96, () => { d.handle([0, 0, 0], 0.12, [0, Q, 0], 0.045); });
  for (const x of [-0.7, 0.7]) { slope(d, x, 2.72, () => { d.block('paint', [0, 0, 0], [0.045, 0.06, 0.05], { ch: 0.01 }); }); slope(d, x * 1.52, 3.12, () => { d.block('paint', [0, 0, 0], [0.12, 0.022, 0.03]).post('paint', [0.05, 0, 0.04], 0.014, 0.03, 7); }); }
  slope(d, 0, 2.45, () => {
    d.panel('paint', [[-0.46, 0, 0.17], [0.46, 0, 0.17], [0.34, 0, -0.19], [-0.34, 0, -0.19]], 0.05, { ch: 0.02 });
    for (const [x, a] of [[-0.29, -0.25], [0, 0], [0.29, 0.25]] as const) scope(d, [x, 0.03, -0.04], a, 0.21, 0.09);
  });
  hatch(d, [0, DECK, 1.99], 0.25, { h: 0.02, hinge: Math.PI });
  for (const s of [-1, 1]) { hatch(d, [s * 0.82, DECK, 1.86], 0.25, { h: 0.02, hinge: Math.PI }); d.block('paint', [s * 0.5, DECK, 2.1], [0.06, 0.06, 0.06]); }
  headlamp(d, [1.41, ufp.y(3.0) + 0.14, 3.0], 0.1, [-0.05, 0, 0]);
  const lamp: V3 = [-1.41, ufp.y(3.0) + 0.14, 2.98];
  d.turned('paint', [[0, -0.1], [0.07, -0.09], [0.1, -0.05], [0.1, 0.05], [0.108, 0.055], [0.108, 0.085], [0.092, 0.085], [0.088, 0.04]], lamp, [-0.05, 0, 0], 20).turned('dark', [[0.089, 0.045], [0, 0.05]], lamp, [-0.05, 0, 0], 14);
  d.both(() => { d.bar('paint', [1.41, ufp.y(3.0) - 0.01, 2.98], [1.41, ufp.y(3.0) + 0.05, 2.98], 0.06, 0.08).wire('paint', [[1.41, ufp.y(2.9), 2.84], [1.41, ufp.y(2.9) + 0.13, 2.82], [1.41, ufp.y(2.9) + 0.13, 2.92]], 0.012, 5); });
  d.place([-1.36, ufp.y(2.72) + 0.09, 2.7], () => { d.turned('paint', [[0, -0.04], [0.06, -0.03], [0.07, 0.03], [0.05, 0.04], [0.03, 0.03], [0, 0.035]], 14).block('paint', [0, -0.1, -0.02], [0.05, 0.06, 0.05]); });
  d.both(() => {
    d.slab('paint', [[SIDE[0] + 0.045, 1.24, 3.11], [TUB, 1.24, 3.11], [TUB, 0.87, 3.09], [SIDE[0] + 0.045, 0.87, 3.09]], 0.034, 0.006).bb('paint', [SIDE[0] + 0.03, 1.09, 3.05], [0.034, 0.3, 0.12], 0.004);
    d.stand([1.47, 1.42, 3.42], [0.975, 0, 0.225], () => { d.handle([0, 0, 0], 0.1, 0.03); }, UP);
    d.stand([1.0, 0.74, KEEL[1] - 0.2], [0, -bow.n[2], bow.n[1]], () => { d.block('cast', [0, 0, 0], [0.07, 0.08, 0.13], { ch: 0.012 }); });
    towEye(d, [0.98, 0.66, 2.96], [0.95, 0, 0], 0.95);
  });
  d.slab('paint', [[-0.24, 0.68, 3.04], [0.24, 0.68, 3.04], [0.15, 0.45, 2.6], [-0.15, 0.45, 2.6]], 0.05, 0.012);
}

function sides(d: Detailer): void {
  d.both(() => {
    d.slab('paint', [[SIDE[0] - 0.02, LOW, FOLD + 0.02], [SIDE[0] + 0.055, LOW, FOLD + 0.02], [SIDE[1] + 0.03, LOW, -2.3], [SIDE[1] - 0.05, LOW, -2.3]], 0.034, 0.006);
    d.panel('paint', [[SIDE[1] + 0.012, LOW + 0.03, -2.3], [SIDE[1] + 0.012, LOW + 0.03, -3.42], [SIDE[1] + 0.012, 1.06, -3.42], [SIDE[1] + 0.012, 1.06, -3.14]].map(([x, y, z]): V3 => [x, y, z]).reverse(), 0.036, { ch: 0.006 });
    d.bar('paint', [SIDE[1] + 0.02, LOW - 0.005, -2.3], [SIDE[1] + 0.02, 1.055, -3.14], 0.06, 0.034);
    d.bar('paint', [SIDE[1] + 0.02, 1.055, -3.14], [SIDE[1] + 0.02, 1.055, -3.42], 0.06, 0.034);
    for (const z of [1.92, -2.25]) wall(d, 1.62, z, () => {
      d.panel('paint', [[0.15, 0, 0.12], [0.15, 0, -0.12], [-0.02, 0, -0.12], [-0.15, 0, -0.03], [-0.15, 0, 0.03], [-0.02, 0, 0.12]].map(([u, y, w]): V3 => [w, y, u]).reverse(), 0.03, { ch: 0.006 });
      for (const [x, y] of [[-0.065, 0.05], [0.065, 0.05], [0, -0.06]] as const) d.vase('paint', [[0.034, 0.028], [0.034, 0.044], [0.016, 0.046], [0, 0.04]], [x, 0, y], 10);
      for (const x of [-0.06, 0.06]) d.stand([x, 0.02, 0.18], [1, 0, 0], () => { d.vase('paint', [[0.05, -0.016], [0.05, 0.016], [0.02, 0.018], [0, 0.012]], 12); });
    });
    for (const y of [1.38, 1.55]) wall(d, y, 0.2, () => { d.vase('paint', [[0.036, 0], [0.036, 0.02], [0.028, 0.026], [0, 0.028]], 10); });
    for (const z of [1.83, 1.125, 0.41, -0.32, -1.03, -1.74, -2.44]) d.turned('base', [[0, 0], [0.1, 0], [0.105, 0.02], [0.105, 0.05], [0.08, 0.065], [0, 0.065]], [TUB, 0.54, z + 0.36], [0, Q, 0], 12).stand([TUB, 0.8, z + 0.14], [1, 0, 0], () => { d.block('base', [0, 0, 0], [0.07, 0.05, 0.12], { ch: 0.01 }).post('base', [0, 0.02, 0.05], 0.02, 0.05, 7); }, UP);
    for (const z of [1.495, 0.795, 0.05, -0.635, -1.38, -2.1]) d.rod('base', [TUB - 0.02, 0.93, z], [1.32, 0.93, z], 0.032, 8);
    eye(d, [1.4, DECK, 1.3], 0, 0.9);
  });
  const x = (y: number, z: number, k = 0.022): V3 => [flank(y, z) + k, y, z];
  d.wire('steel', [x(1.6, 2.72), x(1.54, 2.4), x(1.47, 1.95), x(1.47, 1.5), x(1.51, 1.2), x(1.42, 1.02), x(1.33, 1.15), x(1.35, 1.5), x(1.38, 1.95), x(1.37, 2.4), x(1.42, 2.72)], 0.018, 6, 3);
  for (const y of [1.6, 1.42]) wall(d, y, 2.8, () => {
    d.wire('steel', Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * 0.055, 0.03, Math.cos(a) * 0.075]; }), 0.018, 5, 1).block('paint', [0, 0, 0], [0.04, 0.05, 0.05], { ch: 0.008 });
  });
  d.stand([-flank(1.52, 2.6), 1.52, 2.6], [-1, 0.03, 0], () => {
    d.rod('wood', [0, 0.04, -0.52], [0, 0.04, 0.2], 0.021, 8).rod('steel', [0, 0.04, 0.16], [0, 0.04, 0.34], 0.026, 8);
    d.skin('steel', [[0.26, 0.07], [0.3, 0.115], [0.44, 0.125], [0.54, 0.11], [0.57, 0.08]].map(([z, w]) => [-1, -0.4, 0.4, 1].map((k): V3 => [k * w, 0.03 + 0.03 * k * k, z])), UP, { both: true });
    d.rod('steel', [-0.17, 0.035, -0.85], [-0.17, 0.035, 0.4], 0.018, 7).block('steel', [-0.17, 0.015, 0.4], [0.06, 0.05, 0.07]);
    for (const z of [-0.4, 0.05]) d.block('dark', [0, 0, z], [0.06, 0.066, 0.034], { ch: 0.003 }); for (const z of [-0.7, 0.2]) d.block('dark', [-0.17, 0, z], [0.055, 0.06, 0.034], { ch: 0.003 });
  }, [0, 0, 1]);
}

function stern(d: Detailer): void {
  d.both(() => {
    const a = 0.822, b = SIDE[1] + 0.02, mid = (a + b) / 2, w = b - a;
    for (const y of [1.075, 1.255]) d.bb('paint', [mid, y, STERN - 0.045], [w, 0.034, 0.1], 0.006);
    for (const x of [a + 0.017, b - 0.017]) d.bb('paint', [x, 1.165, STERN - 0.045], [0.034, 0.2, 0.1], 0.006);
    d.bx('dark', [mid, 1.165, STERN - 0.002], [w - 0.04, 0.17, 0.006]); for (const x of [0.96, 1.2, 1.41]) d.bb('paint', [x, 1.165, STERN - 0.03], [0.02, 0.17, 0.06], 0.002);
    d.slab('paint', [[1.62, 1.06, STERN - 0.06], [1.21, 1.06, STERN - 0.06], [1.21, 0.75, STERN - 0.15], [1.62, 0.75, STERN - 0.15]], 0.034, 0.006);
    rear(d, 0.93, 0.81, () => {
      d.vase('paint', [[0.235, 0], [0.235, 0.02], [0.222, 0.03], [0.18, 0.032], [0.17, 0.06], [0, 0.062]], 26).boltRing([0, 0.03, 0], 0.205, 10, 0.012);
      const arc = Array.from({ length: 9 }, (_, i): [number, number] => { const t = (i / 8) * Math.PI; return [Math.cos(t) * 0.155, -0.02 - Math.sin(t) * 0.17]; });
      d.panel('paint', [[-0.155, 0.075, 0.13], [0.155, 0.075, 0.13], [0.155, 0.1, 0.01], [-0.155, 0.1, 0.01]], 0.034, { ch: 0.006 });
      d.panel('paint', arc.map(([x, z]): V3 => [x, 0.08, z]), 0.036, { ch: 0.008 }); hinge(d, [0, 0.07, 0.15], 0.1); d.block('paint', [0, 0.02, -0.21], [0.05, 0.05, 0.05], { ch: 0.008 });
    });
    for (const x of [1.34, 1.445]) d.bar('paint', [x, 1.28, STERN - 0.016], [x, 1.58, STERN - 0.016], 0.034, 0.04, [0, 0, 1]);
    for (const y of [1.365, 1.52]) rear(d, 1.5, y, () => {
      d.panel('paint', [[0.07, 0.03], [0.03, 0.07], [-0.03, 0.07], [-0.07, 0.03], [-0.07, -0.03], [-0.03, -0.07], [0.03, -0.07], [0.07, -0.03]].map(([x, z]): V3 => [x, 0, z]).reverse(), 0.02, { ch: 0.004 }).boltRing([0, 0.02, 0], 0.052, 6, 0.011).rod('steel', [0.02, 0.05, 0], [0.11, 0.05, 0], 0.022, 9).block('paint', [0.02, 0.01, 0], [0.05, 0.07, 0.06]);
    });
    rear(d, 1.545, 1.675, () => { d.vase('paint', [[0.036, 0], [0.036, 0.03], [0.026, 0.034]], 12).vase('red', [[0.026, 0.03], [0.018, 0.045], [0, 0.048]], 10); });
    rear(d, 0.88, 1.68, () => { d.panel('paint', [[-0.06, 0, 0.03], [0.06, 0, 0.03], [0, 0, -0.06]], 0.02, { ch: 0.004 }).block('paint', [0, 0.01, 0.01], [0.04, 0.06, 0.05]); });
    rear(d, 1.25, 1.68, () => { d.block('paint', [0, 0, 0], [0.05, 0.02, 0.11]).block('paint', [0, 0.02, 0], [0.034, 0.04, 0.06], { ch: 0.01 }); });
    d.bar('paint', [0.641, LOW, STERN - 0.005], [0.641, DECK - 0.02, STERN - 0.005], 0.024, 0.014, [0, 0, 1]);
    d.block('cast', [0.17, 0.57, STERN + 0.0], [0.09, 0.08, 0.08], { ch: 0.016 }); d.block('cast', [0.86, 0.52, STERN + 0.05], [0.06, 0.1, 0.09], { ch: 0.012 });
  });
  for (const [x, y] of [[0.54, 0.91], [-0.55, 0.71]] as const) rear(d, x, y, () => { d.vase('paint', [[0.108, 0], [0.108, 0.018], [0.1, 0.024], [0, 0.025]], 20).boltRing([0, 0.02, 0], 0.09, 3, 0.01); });
  rear(d, 0, 1.303, () => {
    const at = pill(1.08, 0.42, 0.04, 0.012, 3); d.panel('paint', face(1.06, 0.4, 0.035), 0.014, { ch: 0.004 }).wire('paint', [...at, at[0]], 0.013, 6, 1);
    for (const x of [-0.4, 0, 0.4]) d.block('paint', [x, 0, 0.225], [0.045, 0.045, 0.08]).block('paint', [x, 0, -0.225], [0.045, 0.045, 0.07]); for (const x of [-0.24, 0.24]) latch(d, [x, 0.02, -0.22], [0, 0, 0], 1.4);
  });
  rear(d, 0, 0.93, () => { d.panel('paint', [[-0.055, 0, -0.045], [0, 0, 0.07], [0.055, 0, -0.045]], 0.02, { ch: 0.004 }).block('cast', [0, 0.015, 0], [0.034, 0.06, 0.06], { ch: 0.01 }); });
  rear(d, 0, 0.71, () => { d.block('paint', [0, 0, 0], [0.15, 0.022, 0.16]).block('cast', [0, 0.02, -0.02], [0.06, 0.09, 0.08], { ch: 0.02 }); for (const x of [-0.055, 0.055]) for (const z of [-0.06, 0.06]) d.nut([x, 0.022, z], 0.011); });
}

export const MESH: Record<'x' | 'z', [number, number]> = { x: [-1.46, -0.5], z: [-3.22, -2.36] };
function deck(d: Detailer): void {
  const [x0, x1] = MESH.x, [z0, z1] = MESH.z, y = DECK;
  d.bx('dark', [(x0 + x1) / 2, y - 0.09, (z0 + z1) / 2], [x1 - x0 + 0.04, 0.01, z1 - z0 + 0.04]);
  for (const x of [x0, x1]) d.bar('paint', [x, y + 0.008, z0], [x, y + 0.008, z1], 0.045, 0.034); for (const z of [z0, z1]) d.bar('paint', [x0, y + 0.008, z], [x1, y + 0.008, z], 0.045, 0.034);
  for (let x = x0 + 0.06; x < x1 - 0.02; x += 0.08) d.bx('steel', [x, y - 0.004, (z0 + z1) / 2], [0.016, 0.012, z1 - z0]); for (let z = z0 + 0.06; z < z1 - 0.02; z += 0.08) d.bx('steel', [(x0 + x1) / 2, y - 0.008, z], [x1 - x0, 0.012, 0.016]);
  for (const x of [-1.2, -0.75]) hinge(d, [x, y + 0.02, z0 - 0.02], 0.14);
  for (const [x, z, w, l] of [[0.52, -2.8, 1.02, 0.84], [0.52, -1.86, 1.02, 0.86], [-0.55, -1.86, 0.9, 0.86]] as const) {
    d.stand([x, y, z], UP, () => { d.panel('paint', face(w, l, 0.05), 0.016, { ch: 0.006 }); }); for (const k of [-0.3, 0.3]) d.handle([x + w * k, y + 0.016, z + l * 0.32], 0.15, 0.035).block('paint', [x + w * k, y + 0.012, z - l * 0.38], [0.1, 0.025, 0.05]);
  }
  d.block('paint', [-1.32, y - 0.004, -1.75], [0.42, 0.08, 0.7], { ch: 0.02 }).stand([-1.32, y + 0.076, -1.72], UP, () => { d.panel('dark', face(0.26, 0.46, 0.12, 4), 0.012, { ch: 0.004 }); });
  for (const [x, z] of [[1.32, -1.9], [1.32, -2.7], [0.02, -1.5]] as const) d.vase('paint', [[0.1, 0], [0.1, 0.014], [0.08, 0.024], [0, 0.026]], [x, y, z], 14);
  for (const x of [0.15, -1.52]) d.wire('cast', [[x, y, -2.28], [x, y + 0.08, -2.29], [x, y + 0.09, -2.22], [x, y + 0.06, -2.19]], 0.018, 6, 2);
  for (const z of [-2.97, -2.4]) d.stand([0, BELLY - 0.001, z], [0, -1, 0], () => { d.cover([0, 0, 0], 0.5, 0.26, 0.012); });
}

export function sprutHull(d: Detailer): void { d.on('hull'); front(d); sides(d); stern(d); deck(d); }
