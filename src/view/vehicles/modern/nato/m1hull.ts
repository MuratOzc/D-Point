import { M1, SKIRTS } from '../../../../content/modern/nato/m1a2.ts';
import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { opened, type Detailer } from '../detail.ts';
import { headlamp, hinge, latch } from '../fittings.ts';
import { ramp } from '../layout.ts';
import { sheet } from './c2hull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], SIDE: V3 = [1, 0, 0], BACK: V3 = [0, 0, -1];
const nose = ramp(1.1, 3.8, 1.46, 1.62), stern = ramp(M1.high, M1.step[1], M1.deck, M1.step[0]);
const GRILLE = [[-1.0, -0.38], [-0.3, 0.32], [0.4, 1.0]] as const;

export function openHull(plates: readonly ArmorPlate[]): ArmorPlate[] {
  let shell = [...plates];
  for (const x of GRILLE) shell = opened(shell, 'hull_rear', { x: [...x], y: [0.98, 1.31], z: [-4, -3.9] });
  return shell;
}

function fenders(d: Detailer): void {
  const rows: [y: number, z: number][] = [[1.1, 3.83], [1.2, 3.8], [1.31, 3.66], [1.385, 3.4], [1.43, 3.0], [1.45, 2.5], [1.462, 1.9], [1.462, 1.6]];
  d.both(() => {
    d.soup('paint', (s) => s.grid(rows.map(([y, z], i): V3[] => {
      const base = Math.min(y - 0.004, nose.y(z) - 0.01), k = Math.min(1, i / 2), t = Math.max(0, i - 4) * 0.02;
      return [[1.752, base - 0.05, z], [1.752, y - 0.07, z], [1.7, y - 0.012, z], [1.6, y, z], [1.24 + t, y, z], [1.15 + t, y - 0.03 * k, z], [1.09 + t, base, z]];
    }), [1, 0.5, 0.2], false));
    d.soup('paint', (s) => { s.quad([1.752, 1.1, 3.83], [1.09, 1.1, 3.83], [1.09, 1.0, 3.6], [1.752, 1.0, 3.6], [0, -1, 0.3]); });
    d.skin('rubber', [[1.12, 3.845], [1.04, 3.88], [0.95, 3.875], [0.88, 3.85]].map(([y, z]): V3[] => [[1.75, y!, z!], [1.4, y!, z! + 0.012], [1.07, y!, z!]]), [0, 0, 1], { both: true });
    d.stand([1.42, 1.125, 3.852], [0, 0.2, 1], () => { d.bolts([-0.3, 0, 0], [0.3, 0, 0], 7, 0.012); }, UP);
    d.block('paint', [1.8, 1.24, 3.72], [0.08, 0.09, 0.2], { ch: 0.006 });
    d.stand([0.94, nose.y(3.6), 3.6], nose.n, () => {
      headlamp(d, [0, 0.095, 0], 0.09);
      d.block('paint', [0, 0, -0.03], [0.2, 0.06, 0.16]).block('paint', [-0.17, 0, 0.09], [0.05, 0.19, 0.06]).block('paint', [0.13, 0, 0.09], [0.06, 0.2, 0.1], { ch: 0.02 }).rod('paint', [-0.19, 0.2, 0.09], [0.15, 0.2, 0.09], 0.032, 9);
      d.vase('paint', [[0.09, 0], [0.09, 0.015], [0.065, 0.02], [0.06, 0.09], [0.05, 0.1], [0, 0.1]], [-0.11, 0, -0.25], 14);
      d.turned('paint', [[0.035, -0.025], [0.07, -0.025], [0.07, 0.025], [0.035, 0.025], [0.035, -0.025]], [0.02, 0.07, -0.42], [0, Q, 0], 12);
      d.bar('paint', [0.06, 0.02, -0.36], [0.06, 0.02, -1.1], 0.05, 0.036);
    });
    d.stand([0.96, 0.56, 3.03], [0, -0.82, 0.57], () => { d.block('steel', [0, 0, 0], [0.13, 0.08, 0.12], { ch: 0.012 }); }, UP);
    d.wire('steel', [[0.915, 0.53, 3.09], [0.905, 0.44, 3.12], [0.96, 0.36, 3.13], [1.015, 0.44, 3.12], [1.005, 0.53, 3.09]], 0.02, 6, 2);
  });
}

function driver(d: Detailer): void {
  const arc = (rx: number, rz: number, y: number): V3[] => [...Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * Math.PI; return [Math.cos(a) * rx, y, Math.sin(a) * rz]; })];
  d.stand([0, nose.y(1.95), 1.95], nose.n, () => {
    sheet(d, 'dark', arc(0.62, 0.36, 0), 0.012, UP); sheet(d, 'paint', arc(0.6, 0.345, 0.006), 0.045, UP); sheet(d, 'paint', arc(0.52, 0.27, 0.05), 0.02, UP);
    d.block('paint', [0, 0, -0.02], [1.02, 0.055, 0.12]).block('paint', [0, 0.13, -0.04], [0.92, 0.026, 0.17], { ch: 0.008 });
    d.pane([0, 0.095, 0.035], 0.32, 0.07, { rim: 0.012, depth: 0.02 }).block('paint', [0, 0.05, -0.05], [0.9, 0.085, 0.1]);
    for (const s of [-1, 1]) d.pane([s * 0.34, 0.093, 0.02], 0.16, 0.062, { rot: [0, s * 0.35, 0], rim: 0.012, depth: 0.02 }).block('paint', [s * 0.64, 0, -0.02], [0.1, 0.05, 0.14]);
  });
}

function flanks(d: Detailer): void {
  d.both(() => {
    SKIRTS.forEach((zy, i) => {
      const [z1, z0] = [Math.max(...zy.map((p) => p[0])), Math.min(...zy.map((p) => p[0]))], t = i < 2 ? 0.06 : 0.04;
      d.prism('paint', zy, 1.83 - t / 2, t, 0.008);
      if (i > 4) return;
      for (const z of [z0 + 0.14, Math.min(z1, 3.4) - 0.14]) { hinge(d, [1.81, 1.312, z], 0.13, [0, Q, 0], 0.02); d.block('paint', [1.775, 1.27, z], [0.08, 0.075, 0.09]); }
      if (i) d.bx('black', [1.831, 0.74, z1 - 0.045], [0.004, 0.1, 0.05]);
    });
    d.bx('black', [1.831, 0.8, 3.28], [0.004, 0.11, 0.1]).nut([1.83, 0.8, 3.28], 0.03);
    sheet(d, 'paint', [[1.79, 1.13, -2.435], [1.79, 0.62, -2.435], [1.79, 0.62, -2.5], [1.79, 0.84, -2.57], [1.79, 0.98, -2.66], [1.79, 1.08, -2.79], [1.79, 1.13, -2.95]], 0.038, SIDE);
    d.bar('paint', [1.755, 1.28, -3.49], [1.755, 1.28, -2.1], 0.02, 0.02);
    d.bar('dark', [1.753, 1.312, -1.4], [1.753, 1.312, 1.6], 0.012, 0.014);
    for (const [y, z] of [[1.6, -2.5], [1.6, -3.2]] as const) d.stand([1.751, y, z], SIDE, () => { d.block('paint', [0, 0, 0], [0.13, 0.012, 0.13]); for (const a of [-0.04, 0.04]) for (const b of [-0.04, 0.04]) d.nut([a, 0.012, b], 0.011); });
  });
}

function engine(d: Detailer): void {
  const slats = (x: number, z: number, w: number, l: number, y: number = M1.high) => { d.block('paint', [x, y, z], [w + 0.08, 0.045, l + 0.08], { ch: 0.008 }).well([x, y + 0.045, z], w, l, Math.round(l / 0.055), { depth: 0.035, slat: 0.03, tilt: 0.8, ribs: 1, lip: 0.02, floor: 'black' }); };
  d.stand([0, stern.y(-1.72), -1.72], stern.n, () => { d.cover([0, 0, 0], 1.9, 0.62, 0.02); });
  slats(-0.62, -2.62, 0.72, 0.62); slats(0.62, -2.62, 0.72, 0.62); slats(0.34, -3.32, 0.9, 0.44);
  d.bar('dark', [0, 1.702, -2.14], [0, 1.702, -3.0], 0.014, 0.006).bar('dark', [-1.12, 1.702, -3.0], [1.12, 1.702, -3.0], 0.014, 0.006);
  d.both(() => {
    d.bar('dark', [1.12, 1.702, -2.14], [1.12, 1.702, -3.48], 0.014, 0.006);
    d.block('paint', [1.42, M1.high, -3.1], [0.4, 0.02, 0.5]).handle([1.42, M1.high + 0.02, -2.92], 0.14, 0.035); hinge(d, [1.42, M1.high + 0.02, -3.33], 0.24);
    d.vase('paint', [[0.12, 0], [0.12, 0.03], [0.09, 0.04], [0, 0.042]], [1.42, M1.high, -2.4], 16);
    d.turned('paint', [[0.035, -0.022], [0.075, -0.022], [0.075, 0.022], [0.035, 0.022], [0.035, -0.022]], [1.04, M1.high + 0.04, -3.6], [0, Q, 0], 12);
    for (const z of [1.2, 0.2, -0.8]) d.vase('paint', [[0.11, 0], [0.11, 0.014], [0.1, 0.018], [0, 0.018]], [1.5, M1.deck, z], 16);
    latch(d, [1.6, M1.deck, -1.1], [0, Q, 0], 1.4);
  });
}

function tail(d: Detailer): void {
  for (const [a, b] of GRILLE) {
    const mid = a < 0 && b > 0, x = (a + b) / 2, w = b - a;
    d.stand([x, 1.145, M1.block], BACK, () => {
      if (mid) d.soup('black', (s) => { const [u, v, h] = [w / 2, 0.16, -0.3]; s.quad([-u, h, -v], [u, h, -v], [u, h, v], [-u, h, v], UP); for (const k of [-1, 1]) { s.quad([k * u, h, -v], [k * u, 0, -v], [k * u, 0, v], [k * u, h, v], [-k, 0, 0]); s.quad([-u, h, k * v], [u, h, k * v], [u, 0, k * v], [-u, 0, k * v], [0, 0, -k]); } });
      else d.well([0, 0, 0], w, 0.32, 7, { depth: 0.12, slat: 0.05, tilt: 0.9, lip: 0.02 });
      for (let i = 0; i < 9; i++) d.rod('paint', [-w / 2 - 0.02, 0.035, -0.17 + i * 0.0425], [w / 2 + 0.02, 0.035, -0.17 + i * 0.0425], 0.0075, 4);
      for (let i = 0; i < 4; i++) d.rod('paint', [-w / 2 + 0.01 + ((w - 0.02) * i) / 3, 0.03, -0.18], [-w / 2 + 0.01 + ((w - 0.02) * i) / 3, 0.03, 0.18], 0.01, 5);
    }, UP);
  }
  for (const x of [-1.06, -0.34, 0.36, 1.06]) d.block('paint', [x, 0.955, -3.99], [0.055, 0.37, 0.08], { ch: 0.01 });
  d.bar('paint', [-1.09, 1.33, -4.0], [1.09, 1.33, -4.0], 0.09, 0.036).bar('paint', [-1.09, 0.95, -4.0], [1.09, 0.95, -4.0], 0.09, 0.04);
  sheet(d, 'paint', [[-0.44, 1.35, -3.96], [0.46, 1.35, -3.96], [0.46, 1.69, -3.73], [-0.44, 1.69, -3.73]], 0.034, [0, 0.5, -1]);
  for (const x of [-0.95, -0.55, 0.55, 0.95]) d.stand([x, 1.515, -3.845], [0, 0.56, -0.83], () => { hinge(d, [0, 0, -0.08], 0.14); });
  d.both(() => {
    d.turned('paint', [[0.13, -0.02], [0.148, -0.02], [0.148, 0.2], [0.13, 0.2], [0.126, 0.05], [0, 0.05]], [1.56, 1.5, -3.5], [0, Math.PI, 0], 22);
    d.turned('redlamp', [[0.07, 0.06], [0.06, 0.075], [0, 0.08]], [1.56, 1.52, -3.5], [0, Math.PI, 0], 14).block('dark', [1.56, 1.41, -3.565], [0.1, 0.05, 0.03]);
    d.block('paint', [1.25, 1.36, -3.55], [0.16, 0.26, 0.1], { ch: 0.012 });
    d.skin('rubber', [[1.28, -3.52], [1.1, -3.55], [0.98, -3.54]].map(([y, z]): V3[] => [[1.76, y!, z!], [1.13, y!, z!]]), BACK, { both: true });
    d.stand([0.94, 0.76, -3.725], [0, -0.79, -0.61], () => { d.block('steel', [0, 0, 0], [0.13, 0.1, 0.12], { ch: 0.012 }); }, UP);
    d.wire('steel', [[0.895, 0.72, -3.79], [0.885, 0.62, -3.81], [0.94, 0.55, -3.82], [0.995, 0.62, -3.81], [0.985, 0.72, -3.79]], 0.019, 6, 2);
  });
  d.block('paint', [0, 0.72, -3.82], [0.28, 0.2, 0.18], { ch: 0.02 }).rod('steel', [0, 0.82, -3.88], [0, 0.82, -4.0], 0.055, 12).block('steel', [0, 0.76, -4.03], [0.15, 0.11, 0.08], { ch: 0.016 });
}

export function hull(d: Detailer): void { d.on('hull'); fenders(d); driver(d); flanks(d); engine(d); tail(d); }
