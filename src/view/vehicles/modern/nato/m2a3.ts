import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { RIDGE, ROOF, ROOF_Y, TOW_BOX } from '../../../../content/modern/nato/m2a3.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { aerial, eye, hatch } from '../fittings.ts';
import { roadWheel, sprocket, trackGear } from '../running.ts';
import { hewn } from './hewn.ts';
import { bradleyHull } from './m2a3hull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], T = 0.036;

function smoke(d: Detailer, x: number): void {
  d.place([x, 0.17, 1.08], () => {
    d.bb('paint', [0, 0, 0.02], [0.16, 0.16, 0.1], 0.012);
    for (const [tx, ty, fan] of [[-0.05, 0.0, -0.12], [0.05, 0.0, 0.12], [-0.12, 0.09, -0.3], [0.12, 0.09, 0.3]] as const) d.place([tx, ty, 0.06], [-0.45, fan, 0], () => {
      d.turned('paint', [[0.03, -0.05], [0.045, -0.02], [0.045, 0.08], [0.049, 0.085], [0.049, 0.22], [0.041, 0.22]], 13).turned('dark', [[0.041, 0.215], [0, 0.17]], 11);
    });
  });
}
function front(d: Detailer): void {
  const slab = (x: number, back: number): V3[] => [[x, 0.12, 1.02 - back], [x, 0.27, 1.1 - back], [x, 0.665, 0.82 - back], [x, 0.655, 0.73 - back], [x, 0.12, 0.88 - back]];
  hewn(d, 'paint', [slab(0.16, 0), slab(0.45, 0), slab(0.82, 0.05)], 0.014); hewn(d, 'paint', [slab(-0.16, 0), slab(-0.55, 0), slab(-0.96, 0.05)], 0.014);
  const face: V3 = [0, 0.58, 0.81];
  for (const [x, w] of [[0.49, 0.56], [-0.56, 0.68]] as const) d.stand([x, 0.47, 0.958], face, () => { for (const z of [-0.2, 0.0, 0.2]) d.bolts([-w / 2, 0, z], [w / 2, 0, z], 4, 0.017); });
  d.stand([0.4, 0.49, 0.944], face, () => { d.bx('dark', [-0.16, 0.002, 0.02], [0.05, 0.004, 0.34]).bx('dark', [0.27, 0.002, -0.1], [0.04, 0.004, 0.2]); });
  smoke(d, 0.5); smoke(d, -0.62);
  d.place([-0.27, 0.12, 1.12], [0, 0, 0.1], () => { d.block('paint', [0, 0, 0], [0.18, 0.26, 0.16], { ch: 0.012 }).bx('dark', [0.02, 0.2, 0.082], [0.05, 0.03, 0.006]); });
}
function flanks(d: Detailer): void {
  const side = (y: number) => -(1.03 + (0.66 - y) * 0.26), slab = (zy: [number, number][]) => hewn(d, 'paint', [0, 0.06].map((o) => zy.map(([z, y]): V3 => [side(y) - o, y, z])), 0.014);
  slab([[0.02, 0.65], [0.4, 0.65], [0.9, 0.28], [0.84, 0.13], [0.2, 0.13], [0.02, 0.3]]); slab([[-0.7, 0.65], [-0.02, 0.65], [-0.02, 0.3], [-0.24, 0.13], [-0.5, 0.13], [-0.7, 0.28]]);
  const bolts = (list: [number, number][]) => { for (const [z, y] of list) d.stand([side(y) - 0.06, y, z], [-1, 0.26, 0], () => { d.turned('paint', [[0.024, 0], [0.02, 0.014], [0, 0.018]], [0, 0, 0], [-Q, 0, 0], 7); }); };
  bolts([[0.1, 0.58], [0.3, 0.58], [0.1, 0.42], [0.36, 0.46], [0.6, 0.4], [0.24, 0.2], [0.52, 0.2], [0.78, 0.2], [0.8, 0.28], [-0.62, 0.58], [-0.55, 0.42], [-0.62, 0.32], [-0.14, 0.58], [-0.1, 0.4], [-0.16, 0.26], [-0.36, 0.18], [-0.56, 0.24]]);
  d.stand([side(0.24) - 0.061, 0.24, -0.36], [-1, 0.26, 0], () => { d.bx('dark', [0, 0, 0], [0.04, 0.004, 0.56]); }, [0, 0, 1]);
  d.wire('paint', [[-1.13, 0.36, -0.46], [-1.14, 0.3, -0.36], [-1.13, 0.36, -0.26], [-1.1, 0.62, -0.26], [-1.08, 0.76, -0.26], [-1.08, 0.82, -0.36], [-1.08, 0.76, -0.46], [-1.1, 0.62, -0.46], [-1.13, 0.36, -0.46]], 0.018, 6);
  d.wire('paint', [[-0.98, 0.66, 0.2], [-1.0, 0.78, 0.16], [-1.0, 0.78, -0.6], [-0.98, 0.66, -0.66]], 0.018, 6);
  for (const i of [3, 4, 5, 6]) {
    const a = ROOF[i]!, b = ROOF[i + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / 0.36)), out: V3 = [a[1] - b[1], 0, b[0] - a[0]];
    if (i === 3) continue;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; d.place([a[0] + (b[0] - a[0]) * t, 0.44, a[1] + (b[1] - a[1]) * t], [0, Math.atan2(out[0], out[2]), 0], () => {
      const w = len / n - 0.03; d.block('paint', [0, 0, 0.06], [w - 0.04, 0.2, 0.09], { top: [w, 0.13], ch: 0.008 }); for (let q = 0; q < 5; q++) d.bx('paint', [-w * 0.38 + q * w * 0.19, 0.1, 0.118], [0.02, 0.17, 0.02]);
    }); }
  }
  d.bead(RIDGE.slice(3, 9).map(([x, z]): V3 => [x * 1.004, 0.24, z * 1.004]), [0, 0.2, -1], 0.024);
}
function viewer(d: Detailer): void {
  const [x, z] = [-1.05, -0.75], ring = (y: number, r: number, inX = 0): V3[] => Array.from({ length: 12 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [x + inX + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
  hewn(d, 'paint', [ring(0.14, 0.22, 0.1), ring(0.3, 0.26, 0.04), ring(0.56, 0.29)], 0.01);
  d.vase('paint', [[0.3, 0.55], [0.32, 0.56], [0.32, 0.75], [0.3, 0.77], [0.2, 0.775], [0.2, 0.82], [0, 0.82]], [x, 0, z], 26); d.bb('paint', [x - 0.27, 0.42, z], [0.05, 0.16, 0.32], 0.01);
  d.place([x, 0.8, z], () => {
    d.bb('paint', [-0.2, 0.25, 0], [0.1, 0.5, 0.5], 0.03).bb('paint', [0, 0.05, 0], [0.4, 0.09, 0.44], 0.014);
    d.turned('paint', [[0.12, 0], [0.12, 0.03], [0.09, 0.045], [0, 0.045]], [-0.25, 0.3, 0.05], [0, -Q, 0], 18);
    const cut: [number, number][] = [[0.2, 0.12], [0.3, 0.24], [0.3, 0.42], [0.2, 0.5], [-0.2, 0.5], [-0.28, 0.42], [-0.28, 0.2], [-0.18, 0.12]];
    hewn(d, 'paint', [-0.14, 0.24].map((q) => cut.map(([cz, cy]): V3 => [q, cy, cz])), 0.016);
    d.pane([0.05, 0.33, 0.3], 0.26, 0.15, { rim: 0.018, depth: 0.026, glass: 'coat' }).handle([0.05, 0.5, 0], 0.16, [0, Q, 0], 0.035);
  });
}
function sight(d: Detailer): void {
  d.place([0.525, ROOF_Y, 0.14], () => {
    d.block('paint', [0, 0, 0], [0.42, 0.31, 0.42], { ch: 0.014 }).block('paint', [0, 0.31, -0.02], [0.34, 0.07, 0.3], { ch: 0.012 });
    d.bb('dark', [0, 0.16, 0.213], [0.34, 0.24, 0.012], 0.004);
    for (const x of [-0.085, 0.085]) d.pane([x, 0.16, 0.214], 0.13, 0.21, { rim: 0.016, depth: 0.03, glass: 'coat' });
    for (let i = 0; i < 9; i++) d.bx('dark', [0, 0.07 + i * 0.023, 0.238], [0.3, 0.004, 0.004]); for (let i = 0; i < 12; i++) d.bx('dark', [-0.145 + i * 0.0264, 0.16, 0.238], [0.004, 0.2, 0.004]);
    for (const s of [1, -1]) d.bb('paint', [0.25 * s, 0.17, 0.3], [T, 0.27, 0.19], [0, 0.5 * s, 0], 0.006).rod('paint', [0.215 * s, 0.05, 0.22], [0.215 * s, 0.28, 0.22], 0.018, 7);
  });
}
function launcher(d: Detailer): void {
  d.place(TOW_BOX[0], () => {
    const [w, h, l] = TOW_BOX[1], f = l / 2, x = w / 2, plan: [number, number][] = [[-x, f], [0.08, f], [0.1, 0.36], [x, 0.26], [x, -0.36], [0.13, -0.56], [0.08, -f + 0.1], [-x, -f + 0.1]];
    hewn(d, 'paint', [-h / 2, h / 2].map((y) => plan.map(([px, z]): V3 => [px, y, z])), 0.02);
    d.bb('paint', [-0.06, 0, f + 0.01], [0.27, h - 0.05, 0.034], 0.012);
    const oval = Array.from({ length: 20 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2, s = Math.sin(a); return [-0.06 + Math.cos(a) * 0.1, s * 0.1 + Math.sign(s || 1) * 0.11, f + 0.026]; });
    d.slab('paint', oval, 0.016, 0.008);
    for (const y of [-0.15, 0.15]) d.bb('paint', [0.118, y, 0.33], [0.05, 0.09, 0.05], 0.008).rod('paint', [0.125, y - 0.06, 0.36], [0.125, y + 0.06, 0.36], 0.02, 8);
    d.bb('paint', [-0.05, 0, -f + 0.05], [0.33, h, 0.12], 0.014);
    for (const y of [0.135, -0.135]) d.turned('paint', [[0.1, -f - 0.012], [0.118, -f - 0.012], [0.124, -f], [0.124, -f + 0.05]], [-0.05, y, 0], 20).turned('black', [[0, -f - 0.012], [0.102, -f - 0.012]], [-0.05, y, 0], 18);
    d.wire('paint', [[x, 0.05, 0.12], [x + 0.05, 0.03, 0.12], [x + 0.05, -0.12, 0.12], [x, -0.14, 0.12]], 0.017, 6, 1); for (const z of [0.1, -0.24]) eye(d, [0, h / 2, z], 0, 0.8);
    d.rod('paint', [-x - 0.16, -0.12, 0.1], [-x + 0.05, -0.12, 0.1], 0.08, 14).bb('paint', [-x - 0.03, 0.1, 0.3], [0.07, 0.36, 0.1], 0.014).rod('steel', [-x - 0.03, 0.0, 0.36], [-0.12, -0.05, 0.42], 0.02, 7).rod('paint', [-x - 0.16, 0.2, 0.2], [-x + 0.05, 0.2, 0.2], 0.045, 10);
  });
}
function roof(d: Detailer): void {
  hatch(d, [0.47, ROOF_Y, -0.42], 0.265, { scopes: 5, h: 0.07, arc: [-2.6, 1.2] });
  hatch(d, [-0.38, ROOF_Y, -0.34], 0.275, { scopes: 7, h: 0.13, arc: [-2.5, 2.5] }); d.vase('paint', [[0.26, 0.8], [0.25, 0.85], [0.17, 0.9], [0, 0.92]], [-0.38, 0, -0.34], 24);
  d.bb('canvas', [-0.12, 0.675, 0.45], [0.46, 0.05, 0.2], [0.3, 0.1, 0], 0.02); d.cover([-0.45, ROOF_Y, 0.2], 0.6, 0.24);
  d.vase('paint', [[0.05, 0], [0.05, 0.02], [0.022, 0.04], [0.018, 0.36], [0.05, 0.37], [0.055, 0.42], [0, 0.43]], [0.25, ROOF_Y, -1.16], 12);
  aerial(d, [-0.55, ROOF_Y, -1.12], 2.3, [-0.03, 0, -0.09]); aerial(d, [0.55, ROOF_Y, -1.0], 2.1, [0.03, 0, -0.09]);
  eye(d, [0.68, ROOF_Y, -0.78], 0.8, 1.1); eye(d, [-0.75, ROOF_Y, 0.44], 0.8, 1.1);
}
function gun(d: Detailer): void {
  d.on('gun').turned('paint', [[0.14, 0.3], [0.15, 0.42], [0.146, 0.5], [0.12, 0.63], [0.08, 0.76], [0.062, 0.8], [0.05, 0.8]], 24);
  d.bb('rubber', [0, 0, 0.2], [0.3, 0.4, 0.16], 0.03);
  d.turned('dark', [[0.022, 0.2], [0.022, 0.56], [0.016, 0.57], [0.016, 0.74], [0.006, 0.74]], [-0.34, 0.1, 0], 9);
  d.on('barrel').turned('dark', [[0.046, 0.76], [0.044, 0.84], [0.036, 0.9], [0.025, 1.62], [0.032, 1.63], [0.032, 1.67], [0.027, 1.68], [0.029, 1.71], [0.038, 1.88], [0.038, 1.9], [0.018, 1.9], [0.014, 1.84], [0, 1.84]], 16);
  for (const z of [1.73, 1.77, 1.81, 1.85]) for (const x of [-1, 1]) d.bx('black', [x * (0.028 + (z - 1.71) * 0.05), 0, z], [0.012, 0.036, 0.016]);
}

export function m2a3(def: GroundDef): VehicleModel {
  const d = model().plates(def.plates.filter((p) => !p.id.startsWith('tow_') && !p.id.startsWith('mantlet')));
  d.welds(def.plates, /^(hull_(deck|ufp|rear|shoulder)|turret_(roof|1_))/, 0.026, 0.016);
  bradleyHull(d, def);
  d.on('turret');
  front(d); flanks(d); viewer(d); sight(d); launcher(d); roof(d); gun(d);
  return {
    groups: d.build(), stains: [[-1.2, 2.1, 1.24, 0.6], [-0.17, 2.31, 2.2, 0.4], [-0.33, 1.6, 2.4, -0.4]],
    running: trackGear({
      r: 0.305, z: [2.0, 1.29, 0.53, -0.45, -1.16, -1.88], wheel: roadWheel({ r: 0.305, w: 0.47, gap: 0.1, tyre: 0.062, hub: 0.06, dish: 0.05, bolts: 10, seg: 26 }),
      sprocket: { y: 0.74, z: 2.84, r: 0.236 }, sprocketGeo: sprocket(0.236, 0.46, 11),
      idler: { y: 0.67, z: -2.5, r: 0.23 }, idlerGeo: roadWheel({ r: 0.23, w: 0.44, gap: 0.1, tyre: 0.02, hub: 0.07, dish: 0.04, holes: 6, seg: 18 }),
      rollers: { y: 0.88, z: [1.65, 0.05, -1.5], r: 0.08, w: 0.3 }, link: { w: 0.533, pitch: 0.1524, pads: 2 }, arm: { from: [0.13, 0.3], dx: -0.27, w: 0.08, r: 0.045 },
    }),
  };
}
