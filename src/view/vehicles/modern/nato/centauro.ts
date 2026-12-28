import type { V3 } from '../../../../core/types/ids.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { BUSTLE, BUSTLE_Z, CENTAURO_TURRET } from '../../../../content/modern/nato/centauro.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { aerial, bin, eye, hatch, hinge, latch, machineGun } from '../fittings.ts';
import { number } from '../layout.ts';
import { sack } from '../stowage.ts';
import { AXLES, centauroHull, tyre } from './centaurohull.ts';
import { along, hewn } from './hewn.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], REST = -3.0;
const ring = (l: number, i: number): V3 => { const s = CENTAURO_TURRET[l]!, p = s.pts[i]!; return [p[0], typeof s.y === 'number' ? s.y : s.y[i]!, p[1]]; };

function armour(d: Detailer): void {
  const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const cell = (i: number, t0: number, t1: number) => {
    const [lo, mid, hi] = [0, 1, 2].map((l) => [mix(ring(l, i), ring(l, i + 1), t0), mix(ring(l, i), ring(l, i + 1), t1)] as const) as [readonly [V3, V3], readonly [V3, V3], readonly [V3, V3]];
    d.panel('grip', [mid[0], mid[1], hi[1], hi[0]], 0.034, { inset: 0.012, ch: 0.01 }).panel('paint', [lo[0], lo[1], mid[1], mid[0]], 0.034, { inset: 0.012, ch: 0.01 });
  };
  d.both(() => { cell(1, 0.04, 0.52); cell(1, 0.52, 1); cell(2, 0, 0.36); cell(2, 0.36, 0.72); cell(2, 0.72, 1); d.bar('dark', ring(0, 1), ring(1, 1), 0.05, 0.05).bar('dark', ring(1, 1), ring(2, 1), 0.05, 0.05).bar('dark', ring(2, 1), ring(3, 1), 0.05, 0.05); });
}
function gunOnRing(d: Detailer, x: number): void {
  d.place([x, 0.76, -0.12], () => {
    d.rod('dark', [0, 0.02, 0.36], [0, 0.16, 0.4], 0.028, 8).bb('dark', [0, 0.17, 0.46], [0.07, 0.05, 0.24], 0.008);
    d.place([0, 0.29, 0.52], () => { machineGun(d, 0.62, { box: x > 0 ? 1 : -1, can: 'canvas', jacket: true }); d.both(() => { d.bb('paint', [0.105, 0.05, 0.16], [0.13, 0.36, 0.034], [0, -0.12, 0], 0.008); }); });
  });
}
function roof(d: Detailer): void {
  for (const s of [1, -1]) {
    hatch(d, [0.53 * s, 0.68, -0.12], 0.285, { scopes: 8, h: 0.09, arc: [-2.7, 2.7] });
    d.hoop('dark', [0.53 * s, 0.8, -0.12], 0.4, 0.018, 28); gunOnRing(d, 0.53 * s);
  }
  d.place([0.46, 0.67, 0.52], () => {
    d.vase('paint', [[0.17, 0], [0.17, 0.03], [0.14, 0.04]], 20); hewn(d, 'paint', [0.02, 0.35].map((y) => [[0.12, 0.13], [0.15, 0.08], [0.15, -0.1], [0.1, -0.15], [-0.1, -0.15], [-0.15, -0.1], [-0.15, 0.08], [-0.12, 0.13]].map(([x, z]): V3 => [x!, y, z!])), 0.02);
    d.pane([0, 0.2, 0.13], 0.17, 0.22, { rim: 0.02, depth: 0.03 }).bb('paint', [0, 0.36, 0.02], [0.32, 0.034, 0.34], 0.01);
  });
  d.bb('paint', [-0.59, 0.875, 0.5], [0.52, 0.034, 0.5], 0.01); for (const x of [-0.7, -0.48]) d.bb('paint', [x, 0.765, 0.73], [0.2, 0.15, 0.034], 0.008).bx('dark', [x + 0.075, 0.765, 0.75], [0.012, 0.1, 0.006]);
  d.bb('canvas', [0, 0.675, 1.1], [0.95, 0.05, 0.2], [0.06, 0, 0], 0.02); for (let i = 0; i < 6; i++) d.nut([-0.4 + i * 0.16, 0.695, 1.17], 0.012);
  d.cover([0, 0.68, -0.6], 0.5, 0.9).cover([0, 0.678, -1.35], 1.5, 0.34);
  d.stand([0.6, 0.665, -2.0], UP, () => { d.cover([0, 0, 0], 0.4, 0.42); for (let i = 0; i < 8; i++) d.bx('dark', [0, 0.018, -0.15 + i * 0.042], [0.32, 0.006, 0.018]); });
  d.vase('paint', [[0.07, 0], [0.07, 0.03], [0.05, 0.04], [0.05, 0.16], [0.075, 0.17], [0.075, 0.25], [0, 0.255]], [-0.45, 0.645, -2.45], 14);
  d.both(() => { aerial(d, [0.66, 0.65, -2.2], 2.1, [0.03, 0, -0.09]); eye(d, [0.9, 0.68, -1.5], 0); });
}
function sides(d: Detailer): void {
  d.both(() => {
    d.stand([1.12, 0.22, -1.08], [1, 0, 0], () => { d.vase('paint', [[0.05, 0], [0.045, 0.05], [0.075, 0.065], [0.075, 0.09], [0.05, 0.105], [0, 0.11]], 14); }, UP);
    d.stand([1.02, 0.4, -1.98], [1, 0.05, -0.16], () => { for (const z of [-0.18, 0, 0.18]) d.rod('paint', [-0.17, 0.07, z], [0.17, 0.07, z], 0.055, 10).rod('dark', [0.1, 0.07, z], [0.12, 0.07, z], 0.06, 10); for (const x of [-0.12, 0.12]) d.bb('paint', [x, 0.02, 0], [0.04, 0.05, 0.56], 0.006); }, [0, 0, 1]);
    for (let i = 0; i < 4; i++) d.stand([1.075, 0.16 + i * 0.125, -1.52], [0.72, 0.18, 0.55], () => { d.vase('paint', [[0.05, -0.06], [0.055, 0.16], [0.048, 0.16]], 12).vase('rubber', [[0.05, 0.155], [0, 0.165]], 10); });
    d.bb('paint', [1.075, 0.35, -1.56], [0.09, 0.54, 0.1], 0.01);
    for (let i = 0; i < 6; i++) { const y = 0.2 + i * 0.085; d.wire('paint', [[0.98, y, -2.2], [1.12, y, -2.28], [1.1, y, -2.84], [0.84, y, -2.9]], 0.017, 5); }
    for (const z of [-2.32, -2.58, -2.8]) d.bar('paint', [1.115, 0.19, z], [1.115, 0.64, z], 0.035, 0.034, [1, 0, 0]);
  });
  d.stand([1.055, 0.36, -1.33], [1, 0.05, 0], () => { d.panel('dark', [[-0.2, 0, -0.17], [-0.2, 0, 0.13], [0.2, 0, 0.13], [0.2, 0, -0.17]], 0.012); for (let i = 0; i < 8; i++) d.bar('paint', [-0.175 + i * 0.05, 0.02, -0.17], [-0.175 + i * 0.05, 0.02, 0.13], 0.034, 0.014, [0.6, 0.8, 0]); }, [0, 0, 1]);
}
function rear(d: Detailer): void {
  d.both(() => { hewn(d, 'paint', [BUSTLE_Z + 0.01, REST].map((z) => along([[0.42, BUSTLE[0]![1]], [0.81, BUSTLE[0]![1]], [0.85, BUSTLE[1]![1]], [0.83, 0.58], [0.7, 0.64], [0.42, 0.64]], z)), 0.014); latch(d, [0.5, 0.56, REST], [-Q, 0, 0]); hinge(d, [0.62, 0.62, REST], 0.2, [-Q, 0, 0]); });
  for (let i = 0; i < 6; i++) d.rod('paint', [-0.43, 0.2 + i * 0.085, REST], [0.43, 0.2 + i * 0.085, REST], 0.017, 6);
  for (const x of [-0.18, 0.18]) d.rod('paint', [x, 0.18, REST - 0.01], [x, 0.64, REST - 0.01], 0.017, 6);
  sack(d, 'canvas', [0.02, 0.23, REST + 0.09], [0.74, 0.32, 0.12]);
  d.turned('paint', [[0, -0.92], [0.05, -0.92], [0.05, 0.92], [0, 0.92]], [0, 0.145, REST - 0.03], [0, Q, 0], 14); for (const x of [-0.5, 0.5]) d.bb('paint', [x, 0.17, REST + 0.05], [0.05, 0.05, 0.14], 0.008);
}
function gun(d: Detailer): void {
  d.on('gun');
  for (const s of [1, -1]) d.stand([0.3 * s, 0.17, 0.56], [0, 0.3, 1], () => { d.vase('paint', [[0.085, -0.12], [0.078, 0.02], [0.07, 0.03]], 14).vase('dark', [[0.066, 0.03], [0.06, 0.06], [0, 0.085]], 14); });
  d.turned('paint', [[0.1, 0.3], [0.1, 0.6], [0.075, 0.62], [0, 0.6]], [-0.3, -0.1, 0], 14).turned('dark', [[0.013, 0.55], [0.013, 0.76], [0, 0.76]], [-0.3, -0.1, 0], 8);
  d.wire('paint', [[0.03, 0.27, 0.74], [0.03, 0.34, 0.76], [0.03, 0.35, 0.8], [0.03, 0.265, 0.84]], 0.017, 6);
  d.on('barrel');
  d.turned('dark', [[0.2, 1.15], [0.215, 1.16], [0.215, 1.2], [0.19, 1.21], [0.165, 1.22]], 28);
  d.turned('paint', [[0.155, 1.15], [0.155, 1.68], [0.163, 1.685], [0.163, 1.8], [0.13, 1.81], [0.118, 2.46], [0.13, 2.465], [0.13, 2.72], [0.108, 2.74], [0.103, 3.2], [0.097, 3.21], [0.09, 3.94], [0.1, 3.96], [0.1, 4.0], [0.105, 4.02], [0.105, 4.46], [0.09, 4.48], [0.084, 4.76], [0.08, 4.79], [0.055, 4.79]], 28).turned('dark', [[0.055, 4.786], [0.053, 4.5], [0, 4.5]], 14);
  for (let i = 0; i < 6; i++) d.turned(i ? 'paint' : 'base', [[0.1, 4.05 + i * 0.075], [0.137, 4.053 + i * 0.075], [0.137, 4.088 + i * 0.075], [0.1, 4.091 + i * 0.075]], 22);
  d.bb('paint', [0, 0.14, 3.93], [0.13, 0.11, 0.2], 0.02);
  for (const z of [2.53, 2.65]) for (const a of [0.5, 2.64]) d.place([0, 0, z], [0, 0, a], () => { d.block('paint', [0.138, -0.02, 0], [0.024, 0.05, 0.05], { ch: 0.004 }); });
}

export function centauro(def: GroundDef): VehicleModel {
  const d = model().plates(def.plates.filter((p) => !p.id.startsWith('mantlet')));
  d.welds(def.plates, /^(hull_(deck|rear|ufp|side|box|brow)|turret_(roof|rear|bustle))/, 0.026, 0.017);
  centauroHull(d);
  number(d, '62', 0.24, 1.445, 1.56, -2.62, 0.21);
  d.on('turret');
  armour(d); roof(d); sides(d); rear(d); gun(d);
  d.on('gun').turned('paint', [[0.3, 0.35], [0.29, 0.7], [0.205, 1.15], [0.1, 1.16]], 28);
  return {
    groups: d.build(), stains: [[-1.42, 1.5, 1.3, 0.5], [0, 2.18, 5.0, 0.6]],
    running: { roadWheels: AXLES.map((z) => ({ y: 0.6, z, r: 0.6 })), wheelGeo: tyre(0.6, 0.36), steers: def.running.contactLength * 2, pivotZ: AXLES[2] },
  };
}
