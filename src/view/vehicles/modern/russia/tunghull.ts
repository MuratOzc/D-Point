import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { polyNormal } from '../../../../content/blueprint.ts';
import { TUNGUSKA } from '../../../../content/modern/russia/tunguska.ts';
import type { Detailer } from '../detail.ts';
import { eye, hatch, headlamp, hinge, latch, scope, towRope } from '../fittings.ts';
import { ramp } from '../layout.ts';
import { pill } from './bmphull.ts';

const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
const Q = Math.PI / 2, UP: V3 = [0, 1, 0], FRONT: V3 = [0, 0, 1], BACK: V3 = [0, 0, -1];
const { ws: W, deck: DECK, tip, chin, shelf, brow, back, tail } = TUNGUSKA;
export const deckAt = (z: number): number => (z > -0.95 ? DECK : z > back[1] ? DECK + ((back[0] - DECK) * (-0.95 - z)) / (-0.95 - back[1]) : back[0] + ((tail[0] - back[0]) * (back[1] - z)) / (back[1] - tail[1]));
const rear = (y: number) => tail[1] + (tail[0] - y) * 0.2 - 0.002;
const facing = (vs: V3[]) => (polyNormal(vs)[1] > 0 ? vs : [...vs].reverse());
const onDeck = (d: Detailer, x: number, z: number, f: () => void) => { d.stand([x, deckAt(z), z], [0, 1, -(deckAt(z + 0.05) - deckAt(z - 0.05)) / 0.1], f); };
const onRear = (d: Detailer, x: number, y: number, f: () => void) => { d.stand([x, y, rear(y)], [0, 0.2, -1], f, UP); };
const profile = (d: Detailer, zy: readonly (readonly [number, number])[], x: number, w: number) => { d.prism('paint', zy.map(([z, y]): [number, number] => [z, y]), x, w, 0.012); };
const ring = (d: Detailer, s = 1): void => {
  d.block('cast', [0, 0, 0.05 * s], [0.13 * s, 0.03, 0.05 * s]);
  d.wire('cast', Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2, y = Math.cos(a); return [Math.sin(a) * 0.075 * s, (0.055 - y * 0.03) * s, (y * 0.08 - 0.03) * s]; }), 0.021 * s, 5, 1);
};

export function lidOn(d: Detailer, x: number, [z0, z1]: readonly [number, number], [y0, y1]: readonly [number, number], hinges: 1 | -1): void {
  const w = z1 - z0, h = y1 - y0;
  d.stand([x, (y0 + y1) / 2, (z0 + z1) / 2], [1, 0, 0], () => {
    d.panel('paint', facing(pill(h, w, Math.min(0.09, w * 0.24), 0, 4)), 0.042, { ch: 0.016 });
    for (const u of [-0.27, 0.27]) d.block('paint', [u * h, 0, hinges * (w / 2 + 0.03)], [0.055, 0.045, 0.1], { ch: 0.01 }).rod('paint', [u * h - 0.035, 0.03, hinges * (w / 2 + 0.03)], [u * h + 0.035, 0.03, hinges * (w / 2 + 0.03)], 0.021, 7);
    for (const u of [-0.34, 0.34]) d.vase('paint', [[0.026, 0.04], [0.026, 0.05], [0.014, 0.052], [0.012, 0.06], [0, 0.06]], [u * h, 0, -hinges * (w / 2 - 0.09)], 8);
  }, FRONT);
}

function bow(d: Detailer): void {
  const nose = ramp(tip[0], tip[1], shelf[0], shelf[1]), glacis = ramp(shelf[0], shelf[1], DECK, brow), face = (x: number, y: number, f: () => void) => { d.stand([x, y, chin[1] + ((y - chin[0]) * (tip[1] - chin[1])) / (tip[0] - chin[0])], [0, -0.81, 1], f, UP); };
  d.both(() => {
    d.prism('paint', [[shelf[1], shelf[0] - 0.02], [shelf[1], 1.7], [2.84, 1.905], [2.72, DECK - 0.01]], 1.22, 0.48, 0.014);
    const hood = ([[1.02, 1.66], [1.06, 1.695], [1.3, 1.705], [1.44, 1.7], [1.475, 1.66], [1.475, 1.56]] as const).map(([x, y]) => [3.24, 3.5, 3.7].map((z, i): V3 => [x, y - i * 0.012, z]));
    d.skin('paint', hood, UP).skin('paint', hood.map((r) => r.map(([x, y, z]): V3 => [x + (x > 1.4 ? -0.02 : x < 1.05 ? 0.02 : 0), y - 0.022, z])), [0, -1, 0]);
    d.skin('paint', [hood.map((r) => r[2]), hood.map(([, , [x, y, z]]): V3 => [x + (x > 1.4 ? -0.02 : x < 1.05 ? 0.02 : 0), y - 0.022, z])], FRONT);
    headlamp(d, [1.35, 1.56, 3.5], 0.088); d.turned('dark', [[0, -0.09], [0.07, -0.07], [0.085, 0], [0.085, 0.06], [0.07, 0.066], [0, 0.066]], [1.14, 1.56, 3.47], 16);
    for (const x of [1.14, 1.35]) d.post('paint', [x, nose.y(3.47) - 0.01, 3.46], 0.022, 0.06, 7);
    for (const x of [1.2, 1.3]) d.turned('paint', [[0, -0.07], [0.036, -0.06], [0.036, 0.03], [0.026, 0.034]], [x, 1.765, 3.36], 10).turned('redlamp', [[0.027, 0.03], [0, 0.036]], [x, 1.765, 3.36], 8); d.block('paint', [1.25, 1.695, 3.34], [0.14, 0.04, 0.08]);
    d.stand([1.2, nose.y(3.8), 3.8], nose.n, () => { d.block('paint', [0, 0, 0], [0.36, 0.012, 0.2], { ch: 0.004 }); for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) d.bx('dark', [(k - 2) * 0.06, 0.013, (i - 1) * 0.055], [0.03, 0.003, 0.024]); });
    face(0.55, 1.22, () => { ring(d); });
    face(0.86, 1.16, () => { d.vase('paint', [[0.11, 0], [0.09, 0.02], [0, 0.024]], 14).slab('cast', [[-0.028, 0, 0.09], [-0.028, 0.13, 0.05], [-0.028, 0.16, -0.05], [-0.028, 0.12, -0.17], [-0.028, 0.07, -0.18], [-0.028, 0.09, -0.06], [-0.028, 0, -0.05]], 0.056, 0.014).rod('steel', [-0.05, 0.1, -0.13], [0.05, 0.1, -0.13], 0.018, 7); });
    d.slab('paint', [[0.9, 0.86, 3.56], [0.9, 0.6, 3.36], [0.9, 0.62, 3.5], [0.9, 0.86, 3.66]], 0.03, 0.008).bar('paint', [0.86, 0.72, 3.5], [1.0, 0.72, 3.5], 0.06, 0.03);
  });
  face(0.18, 0.98, () => { ring(d, 0.8); });
  face(0, 1.2, () => {
    d.block('paint', [0, 0, 0], [0.5, 0.014, 0.24]);
    for (const [x, a] of [[-0.09, 0.45], [0.09, 0.45], [0, -0.7]] as const) d.block('dark', [x, 0.014, 0], [0.07, 0.07, 0.3], { rot: [0, a, 0], ch: 0.012 }).rod('dark', [x - 0.1, 0.07, 0.09], [x + 0.1, 0.07, 0.09], 0.034, 9);
    for (const x of [-0.2, 0.2]) d.rod('dark', [x, 0.05, -0.07], [x + 0.1, 0.05, -0.07], 0.034, 9);
  });
  profile(d, [[3.17, 1.52], [2.98, 1.9], [2.7, 1.965], [2.5, 1.965], [2.44, DECK - 0.01], [2.76, DECK - 0.03]], -0.52, 0.82);
  d.stand([-0.52, 1.94, 2.835], [0, 0.97, 0.22], () => { d.panel('paint', facing([[-0.32, 0, -0.14], [-0.32, 0, 0.13], [0.32, 0, 0.13], [0.32, 0, -0.14]]), 0.02, { ch: 0.006 }).bar('paint', [-0.27, 0.026, -0.1], [0.27, 0.026, 0.1], 0.018, 0.01).bar('paint', [-0.27, 0.026, 0.1], [0.27, 0.026, -0.1], 0.018, 0.01); });
  d.stand([0.45, glacis.y(3.02), 3.02], glacis.n, () => {
    d.panel('dark', facing([[-0.29, 0, -0.18], [-0.32, 0, 0.18], [0.32, 0, 0.18], [0.29, 0, -0.18]]), 0.006).panel('lens', facing([[-0.25, 0.006, -0.15], [-0.28, 0.006, 0.14], [0.28, 0.006, 0.14], [0.25, 0.006, -0.15]]), 0.004);
    for (const x of [-0.33, 0.33]) d.bar('paint', [x * 0.92, 0.02, -0.2], [x, 0.02, 0.2], 0.045, 0.06); d.bar('paint', [-0.34, 0.02, 0.2], [0.34, 0.02, 0.2], 0.05, 0.05).bar('dark', [0.12, 0.03, 0.15], [-0.1, 0.03, 0], 0.012, 0.012);
  });
  d.slab('paint', facing([[0.02, 1.925, 2.86], [0.05, 1.955, 3.08], [0.12, 1.94, 3.2], [0.78, 1.94, 3.2], [0.85, 1.955, 3.08], [0.88, 1.925, 2.86]]), 0.05, 0.018).handle([0.45, 2.0, 3.1], 0.2, 0.05).rod('paint', [0.8, 1.95, 3.1], [0.76, 1.6, 3.18], 0.014, 6);
  for (const x of [0.16, 0.74]) d.block('paint', [x, DECK - 0.01, 2.82], [0.1, 0.05, 0.1]);
  for (const [r, y] of [[0.36, 0], [0.32, 0.034], [0.34, 0.068]] as const) d.stand([0.16, nose.y(3.58) + 0.018 + y, 3.58], nose.n, () => { d.wire('steel', Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * r * 1.45, 0, Math.sin(a) * r * 0.58]; }), 0.019, 6, 1); });
  towRope(d, [[-0.3, nose.y(3.62) + 0.04, 3.62], [-0.6, nose.y(3.55) + 0.024, 3.55], [-0.88, nose.y(3.6) + 0.024, 3.6]], 0.019, nose.n);
}

function guards(d: Detailer): void {
  const rows: [z: number, y: number, low: number][] = [[3.6, 0.99, 0.95], [3.3, 1.22, 1.03], [3.1, 1.3, 1.14], [-3.7, 1.3, 1.14], [-3.93, 1.17, 1.06]];
  d.both(() => {
    for (let i = 0; i < rows.length - 1; i++) {
      const [a, b] = [rows[i], rows[i + 1]], q = (vs: V3[]) => { const n = polyNormal(vs); d.panel('paint', n[0] + n[1] > 0 ? vs : [...vs].reverse(), 0.012, { ch: 0.003 }); d.panel('paint', n[0] + n[1] > 0 ? [...vs].reverse() : vs, 0.004, { ch: 0 }); };
      q([[W, a[1], a[0]], [1.6, a[1] - (a[1] - a[2]) * 0.45, a[0]], [1.6, b[1] - (b[1] - b[2]) * 0.45, b[0]], [W, b[1], b[0]]]);
      q([[1.6, a[1] - (a[1] - a[2]) * 0.45, a[0]], [1.62, a[2], a[0]], [1.62, b[2], b[0]], [1.6, b[1] - (b[1] - b[2]) * 0.45, b[0]]]);
    }
    for (const z of [1.55, -0.1, -1.8]) d.bar('dark', [W + 0.01, 1.31, z], [1.614, 1.24, z], 0.008, 0.008).bar('dark', [1.616, 1.24, z], [1.634, 1.14, z], 0.008, 0.008);
    d.bolts([W + 0.03, 1.3, 2.9], [W + 0.03, 1.3, -3.5], 14, 0.011);
    d.skin('rubber', [[1.07, -3.93], [0.86, -3.97], [0.71, -3.97]].map(([y, z]): V3[] => [[1.6, y, z], [1.04, y, z]]), BACK, { both: true });
    d.bb('paint', [(W + 1.02) / 2, 1.12, rear(1.12) + 0.02], [W - 1.02, 0.26, 0.04], [-0.2, 0, 0], 0.006);
    d.bb('paint', [W - 0.015, 1.1, 3.49], [0.03, 0.2, 0.32], [0.68, 0, 0], 0.006);
    for (const x of [1.12, 1.32, 1.54]) d.stand([x, 0.99, -3.945], BACK, () => { d.nut([0, 0, 0], 0.014); }, UP);
    for (const z of [2.0, 0.8, -0.35, -1.55, -2.55]) d.turned('dark', [[0.055, 0], [0.055, 0.12], [0.04, 0.13], [0.04, 0.3], [0, 0.3]], [1.08, 0.86, z], [-0.4, 0, 0], 9).bb('base', [1.05, 0.84, z - 0.36], [0.1, 0.16, 0.3], 0.02);
  });
}

function left(d: Detailer): void {
  for (const [z, y, h] of [[[2.35, 3.09], [1.3, 1.76], 0], [[1.62, 2.17], [1.32, 1.7], 1], [[-0.64, -0.04], [1.32, 1.72], 1]] as const) lidOn(d, W, z, y, h ? 1 : -1);
  const strip = (dy: number, x: number): V3[] => Array.from({ length: 9 }, (_, i): V3 => { const t = i / 8; return [x, 1.74 + dy - Math.sin(t * Math.PI) * 0.055, 1.18 - t]; });
  d.skin('dark', [strip(0, W + 0.02), strip(0, W + 0.045), strip(-0.12, W + 0.045), strip(-0.12, W + 0.02)], [1, 0, 0]);
  for (const z of [1.2, 0.17]) d.rod('wood', [W + 0.04, 1.62, z], [W + 0.04, 1.84, z], 0.02, 7).block('paint', [W + 0.02, 1.7, z], [0.05, 0.03, 0.06]);
  for (const z of [0.3, 0.08]) d.stand([W, 1.4, z], [1, 0, 0], () => { d.vase('paint', [[0.095, 0], [0.095, 0.018], [0.078, 0.026], [0.06, 0.026], [0.056, 0.012], [0, 0.012]], 16).bar('paint', [-0.05, 0.018, 0], [0.05, 0.018, 0], 0.014, 0.012); }, FRONT);
  d.stand([W, 1.41, -1.935], [1, 0, 0], () => {
    d.block('dark', [0, 0, 0], [0.18, 0.004, 1.92], { ch: 0 }); for (let i = 0; i < 30; i++) for (const s of [-1, 1]) d.bar('steel', [-0.085 * s, 0.014, -0.93 + i * 0.063], [0.085 * s, 0.014, -0.87 + i * 0.063], 0.008, 0.008, UP, false);
    for (const x of [-0.095, 0.095]) d.bar('paint', [x, 0.012, -0.965], [x, 0.012, 0.965], 0.024, 0.024); for (const z of [-0.965, 0.965]) d.bar('paint', [-0.1, 0.012, z], [0.1, 0.012, z], 0.024, 0.024);
  }, FRONT);
  for (const [z, y, w, h] of [[-1.16, 1.73, 0.2, 0.2], [-1.45, 1.62, 0.22, 0.12], [-1.76, 1.62, 0.22, 0.12], [-2.03, 1.62, 0.2, 0.12], [-2.35, 1.62, 0.28, 0.12]] as const) d.stand([W, y, z], [1, 0, 0], () => { d.panel('paint', facing(pill(h, w, 0.025, 0, 2)), 0.018, { ch: 0.006 }); for (const v of [-1, 1]) d.nut([0, 0.018, v * (w / 2 - 0.03)], 0.01); }, FRONT);
  d.stand([W, 1.4, -3.05], [1, 0, 0], () => { d.block('paint', [0, 0, 0], [0.13, 0.016, 0.14]); }, FRONT); d.bar('weld', [W + 0.002, 1.32, -0.95], [W + 0.002, 1.88, -0.95], 0.02, 0.014, FRONT);
}
function right(d: Detailer): void {
  for (const [c, w, y, h] of [[2.7, 0.84, [1.32, 1.72], -1], [1.32, 0.42, [1.34, 1.68], 1], [-0.47, 0.5, [1.33, 1.73], -1], [-1.3, 0.54, [1.34, 1.73], -1], [-3.1, 0.52, [1.34, 1.74], 1]] as const) lidOn(d, W, [c - w / 2, c + w / 2], y, h);
  d.stand([W, 1.56, -2.08], [1, 0, 0], () => {
    d.panel('dark', facing(pill(0.44, 0.34, 0.06, 0, 3)), 0.004); const o = pill(0.46, 0.37, 0.07, 0.03, 3); d.wire('paint', [...o, o[0]], 0.024, 6, 1);
    for (const u of [-0.14, 0, 0.14]) d.bar('paint', [u, 0.03, -0.18], [u, 0.03, 0.18], 0.018, 0.024); for (const v of [-0.06, 0.06]) d.bar('paint', [-0.22, 0.03, v], [0.22, 0.03, v], 0.018, 0.024);
    d.handle([0, 0.02, -0.25], 0.26, 0.05);
  }, FRONT);
  d.stand([W, 1.5, -1.78], [1, 0, 0], () => { d.block('dark', [0, 0, 0], [0.26, 0.004, 0.13]); for (let i = 0; i < 6; i++) d.bar('paint', [-0.11 + i * 0.044, 0.015, -0.065], [-0.11 + i * 0.044, 0.015, 0.065], 0.02, 0.012); for (const v of [-0.075, 0.075]) d.bar('paint', [-0.14, 0.014, v], [0.14, 0.014, v], 0.02, 0.028); }, FRONT);
  d.stand([W, 1.66, 1.92], [1, 0, 0], () => { d.vase('paint', [[0.09, 0], [0.09, 0.014], [0.07, 0.02], [0.07, 0.008], [0, 0.008]], 18); }, FRONT);
}

function deck(d: Detailer): void {
  hatch(d, [0.44, DECK, 2.4], 0.265, { h: 0.04, hinge: 0.6 }); for (const x of [-0.24, 0, 0.24]) scope(d, [0.44 + x, DECK, 2.74 - Math.abs(x) * 0.2], x * 1.4, 0.16, 0.08);
  profile(d, [[3.42, 1.985], [3.4, 1.955], [3.0, 1.8], [2.3, DECK - 0.01], [1.55, DECK - 0.01], [1.55, 1.99], [2.9, 2.06], [3.12, 2.075]], -1.17, 0.5);
  d.block('paint', [1.17, DECK, 1.9], [0.5, 0.13, 0.66], { ch: 0.014 }).cover([1.17, DECK + 0.13, 1.9], 0.44, 0.58, 0.014).block('paint', [1.22, DECK - 0.005, 2.52], [0.44, 0.05, 0.42], { ch: 0.012 }).post('paint', [0.86, DECK, 2.1], 0.07, 0.06, 14);
  d.both(() => { eye(d, [1.36, DECK, 1.4], 0); for (const z of [-1.4, -2.7]) onDeck(d, 0.98, z, () => { d.handle([0, 0.02, 0], 0.2, 0.045); }); });
  onDeck(d, 1.05, -1.94, () => { d.well([0, 0, 0], 0.6, 1.46, 14, { depth: 0.18, tilt: Math.PI - 1.0, slat: 0.1, ribs: 1 }); });
  const lid = (x: number, z: number, w: number, l: number, n: number) => { onDeck(d, x, z, () => { d.panel('paint', facing(pill(w, l, 0.05, 0, 2)), 0.045, { ch: 0.02 }); for (let i = 0; i < n; i++) d.bar('paint', [-w / 2 + (w * (i + 0.5)) / n, 0.05, -l / 2 + 0.08], [-w / 2 + (w * (i + 0.5)) / n, 0.05, l / 2 - 0.08], 0.05, 0.022); }); };
  lid(0, -1.8, 1.2, 1.3, 4); lid(-1.05, -1.5, 0.7, 0.9, 2); lid(0.36, -3.2, 0.68, 1.0, 3); lid(-0.4, -3.2, 0.7, 1.0, 3);
  for (const x of [0.72, 0.02, -0.78]) d.bar('paint', [x, deckAt(-3.3) + 0.07, -3.3], [x, deckAt(-3.75) + 0.1, -3.75], 0.07, 0.05).bar('paint', [x, deckAt(-3.75) + 0.1, -3.75], [x, 1.68, -4.05], 0.07, 0.06);
  d.rod('paint', [0.86, 1.67, -4.07], [-0.86, 1.67, -4.07], 0.036, 10);
  for (const x of [0.78, -0.72]) onRear(d, x, 1.6, () => { d.block('paint', [0, 0, 0], [0.13, 0.08, 0.1]); }); onRear(d, 0.0, 1.57, () => { d.block('paint', [0, 0, 0], [0.17, 0.1, 0.24], { ch: 0.016 }).nut([0, 0.1, -0.05], 0.03, 0.02); });
  onDeck(d, 1.2, -3.2, () => { d.block('paint', [0, 0, 0], [0.46, 0.08, 0.6], { ch: 0.03 }); });
  d.prism('paint', [[-3.22, deckAt(-3.22) - 0.01], [-3.4, deckAt(-3.4) + 0.12], [-3.62, deckAt(-3.62) + 0.14], [-3.7, deckAt(-3.7) - 0.01]], -1.0, 0.5, 0.02);
  d.block('paint', [-1.24, deckAt(-2.05) - 0.005, -2.05], [0.36, 0.14, 0.42], { ch: 0.03, top: [0.3, 0.34] });
}
function stern(d: Detailer): void {
  onRear(d, -0.9, 1.4, () => {
    const drop = [...Array.from({ length: 12 }, (_, i): V3 => { const a = -0.55 + (i / 11) * (Math.PI + 1.1); return [Math.cos(a) * 0.23, 0, 0.05 + Math.sin(a) * 0.23]; }), [-0.07, 0, -0.25] as V3, [0.07, 0, -0.25] as V3];
    d.panel('paint', facing(drop.map(([x, y, z]): V3 => [x * 1.1, y, z * 1.08])), 0.018, { ch: 0.006 }).panel('paint', facing(drop.map(([x, , z]): V3 => [x, 0.018, z])), 0.035, { ch: 0.02 });
    for (const z of [0.12, -0.1]) d.bar('paint', [-0.25, 0.07, z], [0.04, 0.062, z], 0.035, 0.018).rod('paint', [-0.27, 0.05, z - 0.05], [-0.27, 0.05, z + 0.05], 0.03, 8); d.handle([0.15, 0.05, 0.08], 0.14, [0, Q, 0], 0.035);
  });
  const trough: [number, number][] = [[1.17, -4.04], [1.2, -4.2], [1.38, -4.27], [1.46, -4.13]];
  d.skin('paint', trough.map(([y, z]): V3[] => [[0.98, y, z], [-0.27, y, z]]), BACK, { both: true });
  for (let i = 0; i < 3; i++) { const [a, b] = [trough[i], trough[i + 1]]; d.bar('paint', [0.98, a[0], a[1]], [0.98, b[0], b[1]], 0.012, 0.02).bar('paint', [-0.27, a[0], a[1]], [-0.27, b[0], b[1]], 0.012, 0.02); }
  d.rod('paint', [0.98, 1.46, -4.13], [-0.27, 1.46, -4.13], 0.012, 6);
  for (const x of [0.78, -0.06]) d.wire('canvas', [[x, 1.62, -4.035], [x, 1.47, -4.15], [x, 1.38, -4.29], [x, 1.2, -4.22], [x, 1.15, -4.04]], 0.016, 5, 1);
  onRear(d, -0.5, 1.22, () => { d.panel('paint', facing(pill(0.22, 0.2, 0.03, 0, 2)), 0.012, { ch: 0.004 }); });
  onRear(d, -1.29, 1.32, () => { d.block('cast', [0, 0, -0.13], [0.12, 0.07, 0.1], { ch: 0.015 }).wire('cast', [[-0.055, 0.05, -0.12], [-0.06, 0.05, 0.06], [-0.035, 0.05, 0.14], [0.035, 0.05, 0.14], [0.06, 0.05, 0.06], [0.055, 0.05, -0.12]], 0.024, 7, 2).rod('steel', [-0.1, 0.05, -0.12], [0.1, 0.05, -0.12], 0.03, 9); });
  const low = (x: number, y: number, f: () => void) => { d.stand([x, y, -3.5 - ((y - 0.5) / 0.74) * 0.448], [0, -0.448, -0.74], f, UP); };
  d.both(() => {
    onRear(d, 1.3, 1.6, () => { d.block('paint', [0, 0, 0], [0.3, 0.09, 0.09], { ch: 0.01 }); });
    for (const x of [1.21, 1.3, 1.39]) d.turned('paint', [[0, 0], [0.04, 0], [0.042, 0.1], [0.034, 0.11]], [x, 1.71, rear(1.71) + 0.02], [0, Math.PI, 0], 12).turned('redlamp', [[0.035, 0.1], [0, 0.112]], [x, 1.71, rear(1.71) + 0.02], [0, Math.PI, 0], 10);
    for (const [x, y] of [[0.24, 0.87], [0.5, 0.96], [0.5, 0.71]] as const) low(x, y, () => { ring(d, 1.1); });
    low(0.84, 0.9, () => { d.vase('paint', [[0.1, 0], [0.08, 0.02], [0, 0.024]], 12).slab('cast', [[-0.026, 0, 0.08], [-0.026, 0.12, 0.05], [-0.026, 0.15, -0.04], [-0.026, 0.11, -0.15], [-0.026, 0.06, -0.15], [-0.026, 0.08, -0.05], [-0.026, 0, -0.05]], 0.052, 0.013); });
  });
}

export function tungHull(d: Detailer): void { d.on('hull'); bow(d); guards(d); left(d); d.within(FLIP, () => { right(d); }); deck(d); stern(d); for (const z of [1.9, 2.5]) latch(d, [-1.3, DECK + 0.11, z]); hinge(d, [1.17, DECK + 0.144, 1.6], 0.3); }
