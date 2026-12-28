import { BMP_HULL } from '../../../../content/modern/russia/bmp2m.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { Detailer } from '../detail.ts';
import { eye, hinge, scope, towRope } from '../fittings.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], BACK: V3 = [0, 0, -1];
const { nose, bow, sill, wall, lean, deck } = BMP_HULL;
export const LEAN = Math.atan(lean);
export const wallAt = (y: number): number => wall - (y - sill) * lean;
export const roofAt = (z: number): number => {
  if (z > deck[0][0]) return deck[0][1] + ((bow - deck[0][1]) * (z - deck[0][0])) / (nose - deck[0][0]);
  const i = z > deck[1][0] ? 0 : z > deck[2][0] ? 1 : 2, [a, b] = [deck[i], deck[i + 1]];
  return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
};
const roofNormal = (z: number): V3 => [0, 1, -(roofAt(z + 0.05) - roofAt(z - 0.05)) / 0.1];
export function onRoof(d: Detailer, x: number, z: number, f: () => void, fwd?: V3): void { d.stand([x, roofAt(z), z], roofNormal(z), f, fwd); }
const onWall = (d: Detailer, y: number, z: number, f: () => void) => { d.stand([wallAt(y), y, z], [1, lean, 0], f); };

export function pill(w: number, l: number, r: number, y: number, n = 4): V3[] {
  const out: V3[] = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) for (let i = 0; i <= n; i++) {
    const a = (a0 + i / n) * Q;
    out.push([sx * (w / 2 - r) + Math.cos(a) * r, y, sz * (l / 2 - r) + Math.sin(a) * r]);
  }
  return out;
}
export function cushion(d: Detailer, w: number, l: number, r: number, steps: readonly [inset: number, y: number][], n = 4): void {
  const last = steps.at(-1)!, rows = steps.map(([k, y]) => pill(w - 2 * k, l - 2 * k, Math.max(r - k * 0.7, 0.02), y, n));
  d.skin('paint', [...rows, rows[0].map((): V3 => [0, last[1], 0])], UP, { closed: true });
}
const seam = (d: Detailer, w: number, l: number, r: number) => { const at = pill(w, l, r, 0.002, 4); d.wire('dark', [...at, at[0]], 0.007, 4, 1); };

function bowPlate(d: Detailer): void {
  const slope = Math.hypot(1.2, 0.83), face = (x: number, k: number): V3 => [x, 1.27 - 0.83 * k, 3.4 - 1.2 * k], n: V3 = [0, -1.2 / slope, 0.83 / slope], up: V3 = [0, 0.83, 1.2];
  const on = (x: number, k: number, f: () => void) => { d.stand(face(x, k), n, f, up); };
  d.rod('paint', [-1.12, 1.268, 3.395], [1.12, 1.268, 3.395], 0.018, 8);
  for (const x of [-0.88, -0.5, 0, 0.5, 0.88]) hinge(d, [x, 1.285, 3.36], 0.12);
  for (const x of [-0.21, -0.085, 0.085, 0.21]) on(x, 0.17, () => { for (const z of [0.035, -0.035]) d.vase('paint', [[0.048, 0], [0.044, 0.016], [0.028, 0.02], [0.026, 0.045], [0, 0.047]], [0, 0, z], 10); });
  for (const x of [-0.62, -0.28, 0.28, 0.62]) on(x, 0.02, () => { d.block('paint', [0, 0, 0], [0.05, 0.04, 0.06]); });
  d.both(() => {
    on(0.98, 0.2, () => {
      d.vase('paint', [[0.07, 0], [0.06, 0.02], [0, 0.022]], 12);
      d.slab('cast', [[-0.02, 0, 0.09], [-0.02, 0.13, 0.05], [-0.02, 0.15, -0.03], [-0.02, 0.09, -0.1], [-0.02, 0.05, -0.08], [-0.02, 0.08, -0.02], [-0.02, 0, -0.03]], 0.045, 0.01);
    });
    for (const [x, k] of [[0.62, 0.7], [0.95, 0.78]] as const) on(x, k, () => { for (const z of [-0.035, 0.035]) d.block('paint', [0, 0, z], [0.2, 0.012, 0.03], { ch: 0.004 }).bolts([-0.075, 0.012, z], [0.075, 0.012, z], 3, 0.013); });
    for (const [x, k] of [[0.44, 0.32], [0.8, 0.42], [0.6, 0.08], [0.98, 0.06], [0.3, 0.85], [0.75, 0.24]] as const) on(x, k, () => { d.vase('paint', [[0.02, 0], [0.02, 0.05], [0, 0.052]], 8); });
    for (const x of [0.78, 1.02]) on(x, 0.55, () => { d.block('paint', [0, 0, 0], [0.028, 0.07, 0.15], { ch: 0.006 }); });
  });
}
function lampNook(d: Detailer): void {
  d.place([1.2, 1.345, 2.92], () => {
    d.turned('paint', [[0, -0.15], [0.06, -0.14], [0.1, -0.09], [0.115, -0.03], [0.122, 0], [0.122, 0.03], [0.108, 0.034], [0.108, 0.13], [0.1, 0.13], [0.098, 0.04]], 18);
    d.turned('lamp', [[0.1, 0.05], [0.07, 0.066], [0, 0.074]], 16).block('paint', [0, -0.16, -0.05], [0.09, 0.07, 0.12]).block('paint', [0.06, -0.13, -0.27], [0.15, 0.12, 0.1], { ch: 0.012 });
    d.wire('paint', [[-0.11, -0.14, 0.24], [-0.15, -0.02, 0.24], [-0.13, 0.1, 0.23], [0, 0.15, 0.22], [0.13, 0.1, 0.23], [0.15, -0.02, 0.24], [0.11, -0.14, 0.24]], 0.017, 6, 3);
    d.wire('paint', [[0.15, 0, 0.24], [0.17, 0.01, 0.06], [0.17, 0, -0.1], [0.17, -0.16, -0.14]], 0.015, 6, 2);
  });
  d.rod('paint', [1.33, 1.19, 2.86], [1.33, 1.23, 3.0], 0.045, 12).rod('dark', [1.33, 1.231, 2.998], [1.33, 1.233, 3.008], 0.036, 12).rod('paint', [1.33, 1.1, 2.88], [1.33, 1.2, 2.88], 0.045, 10);
}

type Slice = readonly [z: number, out: number, top: number, low: number, inner?: number];
const ribbed = ([z, x, top, low, inner = wallAt(top) - 0.02]: Slice): V3[] => {
  const h = top - low, at = (k: number, o: number): V3 => [x + o, low + h * k, z];
  return [[inner, top + 0.01, z], [x - 0.12, top, z], [x - 0.05, top - 0.012, z], at(0.84, -0.012), at(0.72, 0), at(0.69, 0.013), at(0.62, 0.013), at(0.59, 0), at(0.45, 0), at(0.42, 0.013), at(0.35, 0.013), at(0.32, 0), at(0.2, 0), at(0.17, 0.013), at(0.1, 0.013), at(0.07, 0), at(0, -0.012), [x - 0.05, low - 0.004, z]];
};
function casing(d: Detailer): void {
  const slices: Slice[] = [[2.2, 1.562, 1.27, 0.785], [1.36, 1.562, 1.275, 0.88], [-0.6, 1.562, 1.275, 0.88], [-2.7, 1.562, 1.275, 0.88], [-2.92, 1.548, 1.265, 0.905], [-3.06, 1.51, 1.235, 0.95], [-3.15, 1.45, 1.18, 1.0, 1.36]];
  d.skin('paint', slices.map(ribbed), [0.7, 0.7, 0], { both: true });
  const A: V3 = [1.14, 1.262, 3.385], B: V3 = [1.56, 1.05, 2.98], C: V3 = [1.56, 0.752, 2.5], D: V3 = [1.06, 0.74, 2.633], T: V3 = [1.06, 1.22, 3.325], E: V3 = [1.5, 1.265, 2.42], F: V3 = [1.36, 1.235, 2.58], top = 1.27, low = 0.785;
  const quad = (vs: V3[]) => { d.panel('paint', vs, 0.012, { ch: 0.004 }); };
  quad([T, D, C, B, A]);
  quad([A, B, E, F]);
  quad([B, C, [1.562, low, 2.2], [1.562, 1.2, 2.2], [1.55, 1.2, 2.42]]);
  quad([B, [1.55, 1.2, 2.42], E]);
  quad([F, E, [1.5, top, 2.2], [1.36, top, 2.2]]);
  quad([E, [1.55, 1.2, 2.42], [1.562, 1.2, 2.2], [1.5, top, 2.2]]);
  for (const [a, b] of [[A, B], [B, C], [C, D]]) d.rod('paint', a, b, 0.014, 6);
  d.wire('paint', [[1.57, 1.235, 1.98], [1.572, 1.16, 2.2], [1.572, 0.98, 2.34], [1.568, 0.8, 2.36]], 0.012, 5, 3);
  for (const z of [1.79, -0.11, -1.97]) {
    const low = z > 1.4 ? 0.83 : 0.88;
    d.bx('dark', [1.57, (1.24 + low) / 2, z], [0.012, 1.24 - low, 0.012]);
    for (const y of [low + 0.05, low + 0.13]) d.block('paint', [1.56, y, z], [0.04, 0.03, 0.13], { ch: 0.006 }).bolts([1.575, y + 0.03, z - 0.04], [1.575, y + 0.03, z + 0.04], 2, 0.008);
  }
  for (const z of [1.95, 1.1, 0.35, -0.45, -1.1, -1.75, -2.45]) d.block('paint', [1.44, 1.272, z], [0.12, 0.02, 0.05]);
  d.bx('dark', [1.22, 1.14, -3.0], [0.36, 0.3, 0.02]);
  for (let i = 0; i < 5; i++) d.bar('paint', [1.07, 1.0 + i * 0.066, -3.14 + i * 0.004], [1.44, 1.0 + i * 0.066, -3.14 + i * 0.004], 0.16, 0.012, [0, 1, 0.25]);
  for (const x of [1.075, 1.43]) d.bar('paint', [x, 0.98, -3.14], [x, 1.29, -3.12], 0.016, 0.17, BACK);
}

function door(d: Detailer): void {
  const [w, l, r] = [0.95, 0.95, 0.24];
  d.stand([0.51, 1.045, -3.2], [0, 0.06, -1], () => {
    d.panel('paint', pill(w + 0.05, l + 0.05, r + 0.02, 0).reverse(), 0.02, { ch: 0.006 });
    seam(d, w + 0.012, l + 0.012, r);
    cushion(d, w, l, r, [[0, 0], [0.004, 0.045], [0.025, 0.09], [0.07, 0.122], [0.17, 0.14]], 5);
    d.block('paint', [0.05, 0.1, 0.37], [0.25, 0.09, 0.13], { ch: 0.015 }).bx('dark', [0.05, 0.166, 0.4], [0.19, 0.06, 0.045]);
    d.vase('paint', [[0.062, 0.13], [0.062, 0.152], [0.045, 0.158], [0.016, 0.16], [0.016, 0.175], [0, 0.176]], [0.26, 0, 0.32], 16);
    d.rod('paint', [0.34, 0.13, -0.05], [0.34, 0.2, -0.05], 0.024, 9).bar('paint', [0.36, 0.2, -0.05], [0.2, 0.19, -0.065], 0.03, 0.024);
  }, UP);
  for (const y of [0.68, 1.33]) d.bar('paint', [0.88, y, -3.27], [1.07, y, -3.24], 0.07, 0.08, UP).rod('paint', [1.07, y - 0.06, -3.25], [1.07, y + 0.06, -3.25], 0.034, 9);
}
function rear(d: Detailer): void {
  d.both(() => {
    d.place([0, 0, 0], () => { door(d); });
    d.slab('paint', [[1.02, 0.7, -3.12], [1.02, 0.46, -3.08], [1.02, 0.39, -3.12], [1.02, 0.37, -3.2], [1.02, 0.42, -3.27], [1.02, 0.52, -3.27], [1.02, 0.66, -3.2]], 0.04, 0.01);
    d.rod('cast', [1.08, 1.4, -3.14], [1.08, 1.4, -3.27], 0.045, 10).wire('cast', [[1.08, 1.4, -3.27], [1.15, 1.41, -3.31], [1.2, 1.37, -3.28], [1.17, 1.32, -3.25]], 0.026, 7, 2);
    d.rod('paint', [1.17, 1.51, -3.0], [1.19, 1.5, -3.2], 0.036, 10).turned('redlamp', [[0.034, 0], [0, 0.012]], [1.19, 1.5, -3.2], [0, Math.PI, 0], 10);
  });
  d.stand([0.36, 1.2, -3.345], [0, 0.06, -1], () => { d.block('paint', [0, 0, 0], [0.24, 0.02, 0.2], { ch: 0.006 }).vase('paint', [[0.09, 0.02], [0.085, 0.045], [0, 0.047]], 16).block('paint', [0.08, 0.02, -0.01], [0.09, 0.024, 0.07]); }, UP);
  d.rod('paint', [0, 1.47, -3.15], [0, 1.47, -3.215], 0.042, 12).turned('redlamp', [[0.03, 0], [0, 0.01]], [0, 1.47, -3.216], [0, Math.PI, 0], 10);
}

function port(d: Detailer, z: number, turn = 1): void {
  onWall(d, 1.42, z, () => {
    const round = Array.from({ length: 9 }, (_, i): V3 => { const a = -Q + (i / 8) * Math.PI; return [Math.cos(a + Q) * 0.095, 0, turn * Math.sin(a + Q) * 0.095]; }), drop = [...round, [0, 0, -turn * 0.16] as V3];
    d.panel('paint', turn > 0 ? [...drop].reverse() : drop, 0.014, { ch: 0.004 }).nut([0, 0.014, -turn * 0.1], 0.013).nut([0.05, 0.014, 0], 0.009);
  });
}
const flap = (d: Detailer, z: number) => { onWall(d, 1.41, z, () => { d.panel('paint', pill(0.24, 0.34, 0.06, 0, 3).reverse(), 0.012, { ch: 0.004 }).nut([-0.09, 0.012, 0.12], 0.01); }); };

function mesh(d: Detailer, x: number, z: number, w: number, l: number): void {
  onRoof(d, x, z, () => { d.well([0, 0, 0], w, l, Math.round(l / 0.03), { depth: 0.09, tilt: 1.2, slat: 0.026, ribs: Math.round(w / 0.055), lip: 0.032 }); for (const s of [-1, 1]) d.bolts([s * (w / 2 + 0.016), 0.012, -l / 2], [s * (w / 2 + 0.016), 0.012, l / 2], 5, 0.009); });
}
export const GRILLES = [[-0.58, 0.72, 0.56, 0.44], [0.06, 0.72, 0.54, 0.44], [-1.06, 0.72, 0.24, 0.66]] as const;

function roof(d: Detailer): void {
  for (let i = 0; i < 9; i++) { const z = 2.72 - i * 0.1, w = 1.9 + i * 0.055; onRoof(d, 0, z, () => { d.prism('paint', [[-0.034, 0], [0.03, 0], [-0.004, 0.036], [-0.02, 0.036]], 0, w, 0.004); }); }
  d.both(() => { d.bar('paint', [0.98, roofAt(2.78) + 0.008, 2.78], [1.24, roofAt(1.86) + 0.008, 1.86], 0.05, 0.016); for (let i = 0; i < 6; i++) d.nut([1.0 + i * 0.045, roofAt(2.7 - i * 0.16) + 0.014, 2.7 - i * 0.16], 0.013); });
  onRoof(d, 0, 3.05, () => { d.block('paint', [0, 0, 0], [2.02, 0.012, 0.42], { ch: 0.004 }).panel('paint', pill(1.7, 0.2, 0.05, 0.012, 3).reverse(), 0.012, { ch: 0.006 }); });
  onRoof(d, 0, 1.84, () => { d.block('paint', [0, 0, 0], [2.44, 0.012, 0.09], { ch: 0.003 }).bolts([-1.18, 0.012, 0], [1.18, 0.012, 0], 17, 0.011); });
  onRoof(d, -0.27, 1.46, () => { d.panel('paint', pill(0.66, 0.5, 0.05, 0, 2).reverse(), 0.014, { ch: 0.004 }); seam(d, 0.6, 0.44, 0.04); for (const z of [-0.22, 0.22]) d.bolts([-0.28, 0.014, z], [0.28, 0.014, z], 7, 0.01); d.handle([0.1, 0.014, 0], 0.12, 0.03); });
  for (const z of [1.68, 1.4]) onRoof(d, -0.92, z, () => { d.vase('paint', [[0.085, 0], [0.08, 0.016], [0.03, 0.018], [0.03, 0.03], [0, 0.031]], 16).boltRing([0, 0.016, 0], 0.062, 6, 0.008); });
  onRoof(d, -0.5, 2.36, () => { d.vase('paint', [[0.07, 0], [0.065, 0.04], [0, 0.044]], 14); });
  for (const [x, z, w, l] of GRILLES) mesh(d, x, z, w, l);
  onRoof(d, 0.75, 1.3, () => {
    d.vase('paint', [[0.285, 0], [0.28, 0.018], [0.262, 0.02], [0.262, 0.034], [0.25, 0.042], [0, 0.05]], 30).boltRing([0, 0.044, 0], 0.17, 5, 0.013).handle([-0.05, 0.048, 0.1], 0.13, 0.03);
    d.block('paint', [0.22, 0.01, -0.18], [0.1, 0.05, 0.07]);
    for (const [x, z, a] of [[0, 0.36, 0], [-0.25, 0.3, -0.5], [0.25, 0.3, 0.6], [0.37, 0.02, 1.4]] as const) scope(d, [x, 0.002, z], a, 0.17, 0.075);
  });
  onRoof(d, 0.72, 0.66, () => {
    d.panel('paint', pill(0.52, 0.46, 0.15, 0, 4).reverse(), 0.03, { ch: 0.01 }).boltRing([0, 0.03, -0.02], 0.17, 6, 0.012);
    for (const x of [-0.16, 0.16]) d.block('paint', [x, 0.02, 0.22], [0.05, 0.05, 0.08]); d.rod('steel', [-0.2, 0.05, 0.24], [0.2, 0.05, 0.24], 0.013, 6);
    scope(d, [0, 0.002, 0.33], 0, 0.2, 0.08); scope(d, [0.32, 0.002, 0.2], 0.9, 0.17, 0.075);
  });
  d.both(() => {
    onRoof(d, 0.42, -2.57, () => { d.panel('paint', pill(0.7, 0.84, 0.17, 0, 4).reverse(), 0.018, { ch: 0.007 }); seam(d, 0.71, 0.85, 0.17); d.vase('paint', [[0.045, 0], [0.045, 0.03], [0.02, 0.034], [0, 0.034]], [-0.33, 0.004, 0.03], 12); for (const z of [-0.2, 0.2]) hinge(d, [0.36, 0.012, z], 0.1, [0, Q, 0]); });
    for (const [z, a] of [[-1.98, 1.1], [-2.42, 1.25]] as const) scope(d, [0.98, roofAt(z), z], a, 0.2, 0.065);
    eye(d, [1.0, roofAt(-3.02), -3.02], 0.5, 1); eye(d, [1.13, roofAt(0.1), 0.1], 0, 0.8);
    d.rod('paint', [1.2, 1.6, -1.8], [1.17, 1.56, -3.02], 0.024, 8);
    for (const z of [-1.4, -1.98, -2.52]) port(d, z);
    onWall(d, 1.4, -2.92, () => { d.block('paint', [0, 0, 0], [0.13, 0.05, 0.2], { ch: 0.01 }).rod('paint', [0, 0.05, -0.12], [0, 0.05, 0.12], 0.02, 7); });
    onWall(d, 1.36, 2.28, () => { d.block('paint', [0, 0, 0], [0.09, 0.05, 0.1]); });
    for (const z of [2.0, 0.3, -1.2]) onWall(d, 1.3, z, () => { d.nut([0, 0, 0], 0.016, 0.03); });
  });
  flap(d, 1.42);
  d.both(() => { flap(d, -0.32); });
  towRope(d, [[0.98, 1.6, -3.0], [0.93, 1.614, -2.6], [0.9, 1.632, -2.1], [1.0, 1.645, -1.6], [1.02, 1.645, -1.0]], 0.015);
  d.block('paint', [0.05, 1.6, -1.98], [0.34, 0.06, 0.18]).bx('dark', [0.05, 1.635, -1.98], [0.28, 0.045, 0.185]);
  d.vase('paint', [[0.12, 0], [0.12, 0.02], [0.1, 0.026], [0, 0.026]], [-0.05, roofAt(-1.9), -2.12], 16);
}

export function bmpHull(d: Detailer): void {
  d.on('hull');
  bowPlate(d); roof(d); rear(d);
  d.both(() => {
    lampNook(d); casing(d);
    for (const [z, a, b] of [[1.46, 0.2, 0.62], [0.83, 0.16, 0.55], [-1.94, 0.55, 0.62]] as const) d.rod('paint', [1.1, b + 0.27, z + a * 1.1], [1.13, b - 0.1, z + 0.04], 0.052, 10).rod('steel', [1.13, b - 0.1, z + 0.04], [1.13, 0.4, z], 0.034, 8);
    for (const z of [0.42, -0.85, -1.55]) d.vase('rubber', [[0.05, -0.09], [0.035, -0.05], [0.045, -0.04], [0.03, 0], [0.04, 0.02]], [1.1, 0.86, z], 9);
    d.block('paint', [1.09, 0.63, -2.32], [0.06, 0.12, 0.16]);
  });
}
