import { polyNormal } from '../../../../content/blueprint.ts';
import { SKIRTS } from '../../../../content/modern/nato/challenger2.ts';
import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { MatKey } from '../../kit.ts';
import { opened, type Detailer } from '../detail.ts';
import { drum, headlamp, hinge, latch, lid, towRope } from '../fittings.ts';
import { ramp } from '../layout.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], SIDE: V3 = [1, 0, 0], DECK = 1.56;
const brow = ramp(1.21, 3.62, 1.44, 3), rear = (y: number): number => -3.86 - (y - 1.17) * 0.41, low = (y: number): number => -3.56 - (y - 0.5) * 0.448, chin = (y: number): number => 3.2 + (y - 0.5) * 0.627;
const MESH = [-2.0, -3.0] as const, LOUVRE = [-3.22, -3.9] as const, ROWS = [[0.05, 0.4], [0.45, 0.79], [0.84, 1.15]] as const;
const BAY = { x: 0.4, back: 2.2, front: 3.46, y: 1.27 };

export function openHull(plates: readonly ArmorPlate[]): ArmorPlate[] {
  let shell = opened(plates, 'hatch_driver', { x: [-1, 1] });
  shell = opened(shell, 'hull_glacis', { x: [-BAY.x, BAY.x], z: [BAY.back, 4] });
  shell = opened(shell, 'hull_ufp', { x: [-BAY.x, BAY.x], z: [2, BAY.front] });
  for (const [z1, z0] of [MESH, LOUVRE]) for (const [a, b] of ROWS) for (const x of [[a, b], [-b, -a]] as const) shell = opened(shell, 'hull_deck_2', { x: [...x], z: [z0, z1] });
  return shell;
}

export function sheet(d: Detailer, mat: MatKey, verts: V3[], t: number, out: V3): void {
  const n = polyNormal(verts), flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
  d.slab(mat, flip ? [...verts].reverse() : verts, t, 0.008);
}

function bay(d: Detailer): void {
  const top = (z: number): number => (z > 3 ? brow.y(z) : 1.44 + (3 - z) * 0.08), { x, back, front, y } = BAY;
  d.soup('paint', (s) => {
    s.quad([-x, y, back], [x, y, back], [x, y, front], [-x, y, front], UP);
    for (const k of [1, -1]) {
      const side: V3 = [-k, 0, 0];
      s.quad([k * x, y, back], [k * x, top(back), back], [k * x, top(3), 3], [k * x, y, 3], side);
      s.quad([k * x, y, 3], [k * x, top(3), 3], [k * x, top(front), front], [k * x, y, front], side);
    }
  });
  d.soup('dark', (s) => { s.quad([-x, y, back], [x, y, back], [x, top(back), back], [-x, top(back), back], [0, 0, 1]); });
  d.block('dark', [0, y, back + 0.05], [0.6, 0.2, 0.09]).pane([0, y + 0.12, back + 0.1], 0.36, 0.08, { rim: 0.02, depth: 0.03 });
  d.stand([-0.02, y + 0.02, 2.86], [0, 1, 0.09], () => { lid(d, 0.34, 0.26, { scopes: 0 }); });
  d.block('paint', [0.02, y, 3.3], [0.44, 0.03, 0.1], { ch: 0.01 });
}

function deck(d: Detailer): void {
  d.both(() => {
    for (const [a, b] of ROWS) {
      const x = (a + b) / 2, w = b - a - 0.05;
      for (const [[z1, z0], n, rib] of [[MESH, 15, 9], [LOUVRE, 0, 1]] as const) {
        const z = (z0 + z1) / 2, l = z1 - z0 - 0.06;
        if (n) d.well([x, DECK, z], w, l, 26, { depth: 0.1, slat: 0.02, tilt: 0.2, ribs: rib, lip: 0.035 });
        else d.well([x, DECK, z], l, w, 9, { rot: [0, Q, 0], depth: 0.12, slat: 0.036, tilt: 0.9, ribs: rib, lip: 0.035 });
      }
      for (const s of [-1, 1]) for (const z of [-3.075, -3.155]) d.prism('paint', [[z - 0.045, DECK], [z, DECK + 0.055], [z + 0.045, DECK]], x + s * w * 0.32, 0.05, 0.006);
      d.handle([x, DECK + 0.004, -3.955], 0.2, 0.05);
    }
    d.bar('paint', [0.425, DECK + 0.018, -2.0], [0.425, DECK + 0.018, -3.0], 0.03, 0.036);
    d.stand([1.44, DECK, -2.96], UP, () => {
      d.block('paint', [0, 0, 0], [0.5, 0.15, 1.08], { ch: 0.004 }).block('paint', [0, 0.15, 0], [0.53, 0.045, 1.11], { ch: 0.012 }).bx('dark', [0, 0.151, 0], [0.505, 0.008, 1.085]);
      for (const z of [-0.38, 0, 0.38]) latch(d, [0.252, 0.155, z], [Q, Q, 0], 1.25);
    });
    d.prism('paint', [[-2.4, DECK], [-2.4, DECK + 0.17], [-2.16, DECK + 0.13], [-2.03, DECK + 0.03], [-2.03, DECK]], 1.44, 0.44, 0.01);
    for (let i = 0; i < 4; i++) { const k = i / 3.6; d.bx('black', [1.44, DECK + 0.055 + k * 0.075, -2.052 - k * 0.09], [0.36, 0.022, 0.02]); }
    d.vase('paint', [[0.17, 0], [0.17, 0.03], [0.14, 0.036], [0, 0.036]], [1.42, DECK, -3.72], 18).block('paint', [1.42, DECK + 0.03, -3.56], [0.12, 0.03, 0.06]).rod('paint', [1.3, DECK + 0.05, -3.72], [1.54, DECK + 0.05, -3.72], 0.012, 6);
    for (const [x, z] of [[1.42, 1.33], [1.47, 0.86], [1.42, -0.2], [1.44, -1.2]] as const) d.vase('paint', [[0.15, 0], [0.15, 0.012], [0.14, 0.016], [0, 0.016]], [x, DECK, z], 20);
    for (const z of [-2.5, -2.96, -3.4, -3.75]) d.prism('paint', [[z - 0.11, DECK + 0.012], [z + 0.11, DECK + 0.012], [z + 0.11, DECK - 0.03], [z + 0.05, DECK - 0.075], [z - 0.05, DECK - 0.075], [z - 0.11, DECK - 0.03]], 1.712, 0.03, 0.006);
  });
  d.vase('paint', [[0.17, 0], [0.17, 0.09], [0.12, 0.09], [0.12, 0.02]], [0, DECK + 0.012, -3.5], 8).block('paint', [0, DECK, -3.23], [0.2, 0.09, 0.2], { ch: 0.02 }).bar('paint', [-0.19, DECK + 0.1, -3.08], [0.19, DECK + 0.1, -3.08], 0.05, 0.11);
}

function flanks(d: Detailer): void {
  d.both(() => {
    for (const zy of SKIRTS) {
      const [z1, z0] = [Math.max(...zy.map((p) => p[0])), Math.min(...zy.map((p) => p[0]))], top = Math.min(1.3, ...zy.slice(-1).map((p) => p[1])) - 0.045;
      d.prism('paint', zy, 1.765, 0.036, 0.007);
      d.stand([1.783, top, (z0 + z1) / 2], SIDE, () => { d.bolts([0, 0, -(z1 - z0) / 2 + 0.12], [0, 0, (z1 - z0) / 2 - 0.12], 3, 0.02); });
      for (const k of [-0.24, 0.26]) d.stand([1.783, top - 0.05, (z0 + z1) / 2 + k * (z1 - z0)], SIDE, () => { d.handle([0, 0, 0], 0.13, [0, Q, 0], 0.03); });
      for (const k of [-0.4, 0, 0.4]) d.block('paint', [1.72, top - 0.03, (z0 + z1) / 2 + k * (z1 - z0)], [0.07, 0.05, 0.08]);
    }
    d.bar('paint', [1.703, 1.36, 0.84], [1.703, 1.54, 0.84], 0.05, 0.012, SIDE);
    for (const z of [1.72, 1.2, 0.5, -0.1, -0.5, -0.92, -1.5]) d.prism('paint', [[z - 0.03, 1.55], [z + 0.03, 1.55], [z + 0.012, 1.47], [z - 0.022, 1.47]], 1.714, 0.026, 0.004);
    towRope(d, [[1.742, 1.4, 2.42], [1.742, 1.45, 1.86], [1.742, 1.43, 1.2], [1.742, 1.45, 0.52], [1.742, 1.43, -0.1], [1.742, 1.44, -0.72], [1.742, 1.41, -1.3]], 0.019, SIDE);
    for (const z of [1.86, 0.52, -0.72]) d.stand([1.7, 1.445, z], SIDE, () => { d.block('paint', [0, 0, 0], [0.17, 0.075, 0.08], { top: [0.09, 0.055], ch: 0.02 }); });
    for (const z of [-2.0, -2.18]) d.block('paint', [1.708, 1.42, z], [0.03, 0.045, 0.05]);
  });
}

function bow(d: Detailer): void {
  d.block('paint', [0, 1.125, 3.6], [1.9, 0.085, 0.07], { ch: 0.012 });
  d.both(() => {
    const [a, b] = [0.96, 1.77];
    sheet(d, 'paint', [[a, 1.29, 3.4], [b, 1.29, 3.4], [b, 1.12, 3.79], [a, 1.12, 3.79]], 0.035, [0, 1, 0.4]);
    sheet(d, 'paint', [[a, 1.12, 3.79], [b, 1.12, 3.79], [b, 1.05, 3.85], [a, 1.05, 3.85]], 0.034, [0, 0.4, 1]);
    sheet(d, 'paint', [[a, 1.05, 3.85], [b, 1.05, 3.85], [b, 0.92, 3.87], [a, 0.92, 3.87]], 0.034, [0, 0, 1]);
    for (const x of [a + 0.017, b - 0.017]) d.prism('paint', [[3.42, 1.27], [3.42, 1.08], [3.62, 0.98], [3.87, 0.93], [3.85, 1.05], [3.79, 1.12]], x, 0.034, 0.006);
    for (const k of [0.25, 0.5, 0.75]) d.bar('paint', [a + 0.08, 1.33 - k * 0.17, 3.413 + k * 0.39], [b - 0.08, 1.33 - k * 0.17, 3.413 + k * 0.39], 0.022, 0.012, [0, 0.9, 0.4]);
    d.stand([(a + b) / 2, 1.085, 3.852], [0, 0.65, 0.75], () => { d.bolts([-0.32, 0, 0], [0.32, 0, 0], 7, 0.011); });
    d.stand([0.5, brow.y(3.46), 3.46], brow.n, () => { d.block('paint', [0, 0, 0], [0.1, 0.05, 0.16]).rod('paint', [0, 0.03, 0.02], [0, 0.05, 0.14], 0.03, 8).rod('paint', [0.05, 0.03, -0.1], [0.16, 0.03, -0.18], 0.016, 6); });
    headlamp(d, [0.5, 1.31, 3.67], 0.095);
    d.turned('paint', [[0.05, -0.028], [0.095, -0.028], [0.095, 0.028], [0.05, 0.028], [0.05, -0.028]], [0.92, brow.y(3.4) + 0.05, 3.4], [0, Q, 0], 16);
    d.stand([1.36, brow.y(3.22), 3.22], brow.n, () => {
      d.block('paint', [-0.06, 0, 0], [0.13, 0.1, 0.1]).block('dark', [0.12, 0, 0], [0.1, 0.05, 0.1]).vase('signal', [[0.032, 0.05], [0.03, 0.1], [0, 0.105]], [0.12, 0, 0], 10).block('paint', [0.27, 0, 0], [0.07, 0.09, 0.08]).rod('paint', [-0.3, 0.05, 0.05], [0.32, 0.05, 0.05], 0.012, 6);
      for (const x of [-0.28, -0.2, 0.32]) d.block('paint', [x, 0, 0.03], [0.03, 0.07, 0.05]);
    });
    d.stand([0.62, 0.8, chin(0.8)], [0, -0.53, 0.85], () => {
      d.block('paint', [0, 0, 0.15], [0.26, 0.09, 0.03], { ch: 0.004 }).block('paint', [0, 0, 0.02], [0.05, 0.1, 0.24], { top: [0.045, 0.1], slide: [0, 0.04] });
      d.block('paint', [0, 0, -0.2], [0.22, 0.1, 0.09]).block('paint', [0, 0, -0.29], [0.24, 0.07, 0.08]);
    }, UP);
    for (const x of [0.28, 0.74]) d.handle([x, 0.99, chin(0.99)], 0.14, [Q * 1.2, 0, 0], 0.03);
    d.rod('base', [0.98, 0.8, 3.24], [1.12, 0.8, 3.24], 0.1, 12).block('base', [1.03, 0.72, 3.2], [0.09, 0.3, 0.2], { ch: 0.03 });
  });
  d.stand([-0.33, 0.79, chin(0.79)], [0, -0.53, 0.85], () => { d.vase('paint', [[0.13, 0], [0.13, 0.03], [0.115, 0.04], [0, 0.04]], 20).boltRing([0, 0.04, 0], 0.045, 6, 0.009); }, UP);
  d.stand([0.06, 0.62, chin(0.62)], [0, -0.53, 0.85], () => { d.block('paint', [0, 0, 0], [0.09, 0.09, 0.16], { top: [0.07, 0.07], slide: [0, 0.03] }); }, UP);
}

function stern(d: Detailer): void {
  d.both(() => {
    for (const x of [0.16, 1.08]) sheet(d, 'paint', [[x, 1.52, rear(1.52)], [x, 0.62, low(0.62)], [x, 0.7, low(0.7) - 0.05], [x, 1.18, rear(1.18) - 0.1], [x, 1.5, rear(1.5) - 0.08]], 0.036, SIDE);
    for (const x of [0.32, 0.92]) {
      const arc = (a: number, r: number): V3 => [x, 1.4 + Math.sin(a) * r, -4.29 + Math.cos(a) * r];
      for (let i = 0; i < 6; i++) d.bar('paint', arc(0.45 - i * 0.42, 0.305), arc(0.03 - i * 0.42, 0.305), 0.05, 0.036, [0, Math.sin(0.24 - i * 0.42), Math.cos(0.24 - i * 0.42)]);
      d.bar('paint', [x, 1.52, rear(1.52) + 0.02], [x, 1.53, -4.03], 0.05, 0.05).bar('paint', [x, 1.16, rear(1.16) + 0.02], [x, 1.17, -4.1], 0.05, 0.05);
    }
    for (const [y, z] of [[1.1, -4.16], [1.115, -4.41]] as const) d.rod('paint', [0.18, y, z], [1.08, y, z], 0.024, 8);
    drum(d, [0.62, 1.4, -4.29], 0.86, 0.265);
    d.block('paint', [1.4, 1.2, rear(1.32) - 0.05], [0.42, 0.24, 0.1], { ch: 0.012 });
    d.pane([1.52, 1.32, rear(1.32) - 0.1], 0.07, 0.17, { rot: [0, Math.PI, 0], rim: 0.01, depth: 0.03, glass: 'redlamp' }).pane([1.37, 1.29, rear(1.32) - 0.1], 0.14, 0.09, { rot: [0, Math.PI, 0], rim: 0.01, depth: 0.03, glass: 'redlamp' });
    for (const y of [1.23, 1.38]) d.wire('paint', [[1.6, y, rear(1.32) - 0.08], [1.58, y, rear(1.32) - 0.16], [1.27, y, rear(1.32) - 0.16], [1.25, y, rear(1.32) - 0.08]], 0.009, 5, 1);
    sheet(d, 'paint', [[1.04, 1.2, -3.84], [1.76, 1.2, -3.84], [1.76, 0.5, -3.82], [1.66, 0.4, -3.81], [1.12, 0.4, -3.81], [1.04, 0.5, -3.82]], 0.035, [0, 0, -1]);
    d.prism('paint', [[-3.62, 1.2], [-3.84, 1.2], [-3.82, 0.5], [-3.64, 0.62]], 1.742, 0.035, 0.008);
    for (const x of [1.22, 1.58]) d.bar('paint', [x, 1.1, -3.878], [x, 0.56, -3.858], 0.05, 0.014, [0, 0, -1]);
    for (const y of [0.74, 0.92, 1.09]) d.bar('paint', [1.762, y, -3.66], [1.762, y - 0.1, -3.8], 0.04, 0.012, SIDE);
    d.stand([0.6, 0.74, low(0.74)], [0, -0.41, -0.91], () => { d.block('steel', [0, 0, 0], [0.09, 0.12, 0.16], { top: [0.07, 0.08], slide: [0, 0.03] }); }, UP);
  });
  for (const y of [0.9, 1.08]) d.rod('paint', [-1.0, y, low(y) - 0.07], [1.0, y, low(y) - 0.07], 0.045, 10);
  d.block('paint', [0, 0.56, -3.72], [0.3, 0.2, 0.2]).block('steel', [0, 0.6, -3.86], [0.18, 0.13, 0.12], { ch: 0.02 }).rod('steel', [-0.13, 0.66, -3.88], [0.13, 0.66, -3.88], 0.022, 8);
}

export function hull(d: Detailer): void {
  d.on('hull');
  bay(d); deck(d); flanks(d); bow(d); stern(d);
  for (const s of [1, -1]) hinge(d, [s * 0.6, DECK, 1.42], 0.2);
}
