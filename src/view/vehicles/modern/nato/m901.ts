import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { HINGE, NOSE, NOSE_Z, TUBE } from '../../../../content/modern/nato/m901.ts';
import type { AnimatedNode, VehicleModel } from '../../model.ts';
import { model, opened, type Detailer } from '../detail.ts';
import { machineGun } from '../fittings.ts';
import { number } from '../layout.ts';
import { raising } from '../raise.ts';
import { cut, disc, type Outline } from './cut.ts';
import { along, hewn } from './hewn.ts';
import { carrierGear } from './m901gear.ts';
import { carrierHull } from './m901hull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], OUT: V3 = [1, 0, 0], AHEAD: V3 = [0, 0, 1], BACK: V3 = [0, 0, -1];
const LONG = 0.93 - HINGE[1], TAIL = -0.47;

function arms(): Detailer {
  const d = model(), round = (y: number, r: number, from: number): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = from + (i / 8) * Math.PI; return [Math.cos(a) * r, y + Math.sin(a) * r]; });
  d.on('turret').both(() => {
    d.prism('paint', [...round(LONG, 0.15, 0), ...round(0, 0.215, Math.PI)], 0.57, 0.12, 0.014);
    d.turned('paint', [[0.165, 0.6], [0.165, 0.65], [0.15, 0.665], [0.14, 0.67], [0.135, 0.76], [0.115, 0.785], [0, 0.79]], [0, LONG, 0], [0, Q, 0], 24);
    d.turned('paint', [[0.185, 0.62], [0.185, 0.64], [0.17, 0.652], [0.085, 0.652], [0.08, 0.69], [0.07, 0.7], [0, 0.702]], [0, 0, 0], [0, Q, 0], 24);
    d.boltHoop([0.64, 0, 0], 0.15, 6, 0.014).boltHoop([0.655, LONG, 0], 0.152, 10, 0.012);
    d.prism('paint', [[0.13, 0.17], [0.13, 0.4], [0.02, 0.485], [-0.12, 0.42], [-0.13, 0.17], [0, 0.23]], 0.645, 0.034, 0.008);
    d.stand([0.662, 0.3, 0], OUT, () => { for (const z of [-0.1, 0.1]) d.bolts([-0.09, 0, z], [0.09, 0, z], 3, 0.013); }, AHEAD);
  });
  d.bb('paint', [0, 0.22, 0.09], [1.03, 0.64, 0.05], 0.012).bb('paint', [0, -0.05, 0], [1.03, 0.13, 0.22], 0.02).bb('paint', [0, 0.24, -0.09], [1.03, 0.48, 0.04], 0.012);
  d.bb('paint', [0.12, 0.18, 0.13], [0.5, 0.34, 0.045], 0.012).bb('paint', [-0.33, 0.24, 0.13], [0.22, 0.24, 0.045], 0.01);
  for (const s of [1, -1] as const) d.stand([0, 0.22, s * 0.114], [0, 0, s], () => { for (const x of [-0.47, 0.47]) d.bolts([x, 0, -0.27], [x, 0, 0.27], 6, 0.012); if (s > 0) d.bolts([-0.36, 0, 0.28], [0.36, 0, 0.28], 6, 0.012); }, UP);
  d.turned('paint', [[0.06, -0.52], [0.06, 0.52]], [0, LONG, 0], [0, Q, 0], 12);
  d.wire('rubber', [[0.3, -0.06, -0.14], [0.32, 0.18, -0.17], [0.26, 0.42, -0.14], [0.2, 0.56, -0.06]], 0.018, 6).wire('rubber', [[0.36, -0.06, -0.14], [0.38, 0.16, -0.17], [0.32, 0.42, -0.14], [0.26, 0.56, -0.06]], 0.018, 6);
  return d;
}

function lining(d: Detailer, hole: Outline, z0: number, z1: number): void {
  const [cx, cy] = [0, 1].map((k) => hole.reduce((sum, p) => sum + p[k]!, 0) / hole.length) as [number, number];
  d.soup('dark', (s) => {
    hole.forEach(([x0, y0], i) => { const [x1, y1] = hole[(i + 1) % hole.length]!; let n: V3 = [y1 - y0, x0 - x1, 0]; if (n[0] * (cx - x0) + n[1] * (cy - y0) < 0) n = [-n[0], -n[1], 0]; const l = Math.hypot(n[0], n[1]); s.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], [n[0] / l, n[1] / l, 0]); });
  });
  d.bx('black', [cx, cy, z1], [0.44, 0.5, 0.004]);
}
function face(d: Detailer): void {
  const [z0, z1] = NOSE_Z, half: Outline = [[0.13, -0.19], [0.33, -0.145], ...[...NOSE].reverse()], outline: Outline = [...half, ...[...half].reverse().map(([x, y]) => [-x, y] as const)];
  const sight: Outline = [[-0.05, 0.3], [0.14, 0.29], [0.165, 0.19], [0.1, -0.02], [0.03, -0.165], [-0.09, -0.155], [-0.2, -0.07], [-0.2, 0.05]], tube = (s: number) => disc(s * TUBE.x, TUBE.y, 0.088);
  cut(d, 'paint', outline, [sight, tube(1), tube(-1)], z0, z1 - z0);
  lining(d, sight, z1 - 0.01, 0.52);
  d.bead([...sight, sight[0]!].map(([x, y]): V3 => [x, y, z1]), AHEAD, 0.022, 'paint');
  for (const [x, y, r] of [[-0.035, 0.09, 0.075], [0.07, 0.17, 0.05], [-0.06, -0.06, 0.04]] as const) d.turned('dark', [[r, 0.52], [r, 0.8], [r * 0.86, 0.8], [r * 0.84, 0.77]], [x, y, 0], 18).turned('lens', [[r * 0.86, 0.775], [0, 0.785]], [x, y, 0], 16);
  d.bb('paint', [0.0, 0.03, 0.66], [0.3, 0.035, 0.06], 0.006);
  d.both(() => {
    cut(d, 'paint', [[TUBE.x - 0.13, TUBE.y - 0.13], [TUBE.x + 0.13, TUBE.y - 0.13], [TUBE.x + 0.13, TUBE.y + 0.12], [TUBE.x - 0.13, TUBE.y + 0.12]], [disc(TUBE.x, TUBE.y, 0.088)], z1 - 0.002, 0.018);
    d.turned('dark', [[0.09, 0.5], [0.09, z1 + 0.01]], [TUBE.x, TUBE.y, 0], 18).turned('dark', [[0.09, z1 + 0.01], [0.09, 0.5]], [TUBE.x, TUBE.y, 0], 18).turned('black', [[0.09, 0.6], [0, 0.6]], [TUBE.x, TUBE.y, 0], 16);
    for (const x of [-0.105, 0, 0.105]) for (const y of [-0.105, 0.095]) d.stand([TUBE.x + x, TUBE.y + y, z1 + 0.016], AHEAD, () => { d.nut([0, 0, 0], 0.014); }, UP);
    d.prism('paint', [[z0, -0.145], [z0, -0.11], [0.66, -0.08], [0.66, -0.11]], 0.6, 0.24, 0.006);
    d.block('paint', [0.16, 0.32, 0.82], [0.045, 0.085, 0.06]).block('paint', [0.16, 0.32, 0.3], [0.045, 0.085, 0.06]);
  });
}
function rear(d: Detailer): void {
  const bay = (x: number, w: number): Outline => { const l = x - w / 2, r = x + w / 2, c = 0.045; return [[l, -0.03], [r, -0.03], [r, 0.27], [r - c, 0.32], [l + c, 0.32], [l, 0.27]]; };
  const bays = [bay(0.33, 0.24), bay(0, 0.28), bay(-0.33, 0.24)];
  cut(d, 'paint', [[-0.5, -0.08], [0.5, -0.08], [0.5, 0.43], [-0.5, 0.43]], bays, TAIL - 0.02, 0.036);
  for (const b of bays) lining(d, b, TAIL, TAIL + 0.3);
  d.both(() => {
    d.turned('dark', [[0.1, 0.22], [0.1, 0.42]], [TUBE.x, 0.05, 0], [0, Math.PI, 0], 18).turned('black', [[0.1, 0.415], [0, 0.4]], [TUBE.x, 0.05, 0], [0, Math.PI, 0], 16);
    const curve: [number, number][] = [[0.4, 0.45], [0.5, 0.445], [0.555, 0.425], [0.588, 0.385], [0.6, 0.33], [0.6, 0.12]], inner = curve.map(([x, y], i): [number, number] => (i < 2 ? [x, y - 0.034] : i < 4 ? [x - 0.024, y - 0.026] : [x - 0.034, y]));
    curve.slice(1).forEach((b, i) => { const q = [curve[i]!, b, inner[i + 1]!, inner[i]!]; hewn(d, 'paint', [along(q, TAIL - 0.08), along(q, -0.13)], 0.003); });
    d.bb('paint', [0.535, 0.3, -0.3], [0.07, 0.07, 0.07], 0.01);
    d.stand([0.5, 0.05, 0.3], OUT, () => { for (const z of [0.02, 0.32, 0.56]) d.bolts([-0.11, 0, z], [0.05, 0, z], 3, 0.012); d.bolts([-0.11, 0, -0.66], [-0.11, 0, -0.1], 5, 0.012); }, AHEAD);
    d.stand([0.5, 0.38, 0], OUT, () => { d.bolts([0, 0, -0.08], [0, 0, 0.07], 2, 0.012); }, AHEAD);
    d.turned('paint', [[0.16, 0.5], [0.16, 0.51]], [0, 0, 0], [0, Q, 0], 20);
  });
  d.stand([0, 0.43, -0.2], UP, () => { d.both(() => { d.bolts([0.42, 0, -0.2], [0.42, 0, 0.26], 4, 0.013); }); d.bolts([-0.3, 0, 0.26], [0.3, 0, 0.26], 4, 0.013); });
  d.block('paint', [-0.04, 0.43, -0.04], [0.32, 0.15, 0.27], { ch: 0.03, top: [0.2, 0.19] });
  d.stand([0, 0.32, 0.5], UP, () => { d.both(() => { d.bolts([0.17, 0, -0.32], [0.17, 0, 0.34], 5, 0.012); }); d.block('paint', [-0.03, 0, 0.0], [0.24, 0.02, 0.36], { ch: 0.006 }); });
  d.stand([0, 0.3, TAIL - 0.02], BACK, () => { d.bolts([-0.44, 0, 0.09], [0.44, 0, 0.09], 7, 0.012); }, UP);
  d.bb('paint', [0, -0.1, 0.06], [0.98, 0.05, 0.3], 0.012).bb('dark', [0, -0.09, 0.45], [0.62, 0.05, 0.36], 0.01);
  number(d, '21', 0.18, 0.604, 0.24, -0.34);
}
function cupola(d: Detailer): void {
  d.vase('paint', [[0.7, 0.004], [0.7, 0.03], [0.62, 0.035], [0.59, 0.035]], 40).boltRing([0, 0.03, 0], 0.66, 20, 0.014);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Q * 4, [x, z] = [Math.sin(a), Math.cos(a)];
    if (z > 0.75) continue;
    d.stand([x * 0.52, 0.118, z * 0.52], [x * 0.884, 0.468, z * 0.884], () => { d.block('paint', [0, 0, 0], [0.225, 0.034, 0.145], { ch: 0.008 }).bx('lens', [0, 0.035, 0], [0.17, 0.004, 0.085]); }, UP);
    const b = a + Q / 6; if (Math.cos(b) < 0.72) d.stand([Math.sin(b) * 0.525, 0.15, Math.cos(b) * 0.525], [Math.sin(b) * 0.9, 0.42, Math.cos(b) * 0.9], () => { d.block('paint', [0, 0, 0], [0.05, 0.045, 0.1], { ch: 0.006 }).nut([0, 0.045, 0], 0.014); }, UP);
  }
  d.vase('paint', [[0.43, 0.2], [0.43, 0.225], [0.4, 0.23], [0.4, 0.265], [0.37, 0.29], [0.24, 0.335], [0.1, 0.355], [0, 0.357]], 32).handle([0.2, 0.33, -0.08], 0.16, 0.04);
  d.bb('paint', [0, 0.24, -0.43], [0.3, 0.09, 0.13], 0.014).rod('paint', [-0.19, 0.27, -0.46], [0.19, 0.27, -0.46], 0.03, 10);
  for (const x of [-0.11, 0.11]) d.bb('paint', [x, 0.3, -0.36], [0.05, 0.036, 0.24], [-0.12, 0, 0], 0.008);
  d.hoop('paint', [0, 0.285, 0], 0.47, 0.018, 36);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Q * 4; d.rod('paint', [Math.sin(a) * 0.465, 0.19, Math.cos(a) * 0.465], [Math.sin(a) * 0.47, 0.285, Math.cos(a) * 0.47], 0.018, 7); }
  d.both(() => {
    d.prism('paint', [[0.16, 0.035], [0.74, 0.035], [0.66, 0.26], [0.56, 0.36], [0.44, 0.36], [0.3, 0.2]], 0.46, 0.06, 0.012); d.bar('paint', [0.46, 0.06, 0.2], [0.43, 0.06, -0.12], 0.08, 0.06);
    d.stand([0.49, 0.12, 0.6], OUT, () => { d.bolts([0, 0, -0.1], [0, 0, 0.08], 3, 0.014); }, AHEAD);
  });
  d.bb('paint', [0, 0.1, 0.64], [0.88, 0.13, 0.1], 0.014);
  d.place([-0.74, 0.43, 0.06], () => { machineGun(d, 0.54, { box: -1 }); d.vase('paint', [[0.03, -0.3], [0.03, -0.1], [0.045, -0.09], [0.045, -0.05]], [0, 0, -0.08], 10); });
  d.bar('paint', [-0.5, 0.14, 0.04], [-0.74, 0.14, 0.0], 0.07, 0.05);
}

export function m901(def: GroundDef): VehicleModel {
  const shell = opened(def.plates, 'engine_grille', { x: [-1.08, -0.22], z: [0.68, 1.32] }).filter((p) => !['hood_back', 'head_back', 'head_front'].includes(p.id) && !p.id.startsWith('nose'));
  const d = model().plates(shell);
  d.welds(def.plates, /^hull_(deck|ufp|rear|side)/, 0.024, 0.014);
  carrierHull(d);
  d.on('turret'); cupola(d);
  d.on('gun'); face(d); rear(d);
  const arm: AnimatedNode = { name: 'own', group: 'turret', pivot: HINGE, axis: OUT, gain: 0, parts: arms().parts('turret') };
  return { groups: d.build(), nodes: [arm], animate: raising, stains: [[-1.08, 2.0, 0.8, 0.5], [0, 0.5, -2.1, 0.3]], running: carrierGear() };
}
