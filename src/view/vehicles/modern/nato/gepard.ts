import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, polyNormal } from '../../../../content/blueprint.ts';
import type { AnimatedNode, VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { aerial, eye, hinge, latch } from '../fittings.ts';
import { across, mid3 } from '../soup.ts';
import { gepardGear, gepardHull } from './gepardhull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], OUT: V3 = [1, 0, 0], ROOF = 1.2, GUN = 1.25;

function searchRadar(): AnimatedNode {
  const d = model(), turn: V3 = [0, Math.PI, 0], us = [-1, -0.985, -0.94, -0.86, -0.72, -0.4, 0, 0.4, 0.72, 0.86, 0.94, 0.985, 1], vs = [-1, -0.82, -0.45, 0, 0.45, 0.82, 1];
  const at = (u: number, v: number, back = 0): V3 => { const k = Math.max(0.3, (1 - u ** 6) ** 0.5), w = (v * k) ** 2; return [u, 0.94 + v * k * 0.38, 0.2 * u * u + (v < 0 ? 0.24 : 0.16) * w - 0.12 - back]; };
  d.place([0, 0, 0], turn, () => {
    d.skin('base', vs.map((v) => us.map((u) => at(u, v))), [0, 0, 1]).skin('base', vs.map((v) => us.map((u) => at(u, v, 0.05))), [0, 0, -1]);
    const rim: V3[] = [...us.map((u) => at(u, 1, 0.025)), ...vs.slice(0, -1).reverse().map((v) => at(1, v, 0.025)), ...us.slice(0, -1).reverse().map((u) => at(u, -1, 0.025)), ...vs.slice(1).map((v) => at(-1, v, 0.025))];
    d.wire('base', rim, 0.032, 5, 1);
    d.vase('paint', [[0.2, -0.02], [0.2, 0.02], [0.17, 0.03], [0, 0.03]], 20).bb('dark', [0, 0.12, 0], [0.2, 0.2, 0.22], 0.012).prism('base', [[0.08, 0.16], [-0.12, 0.16], [-0.17, 0.7], [-0.06, 0.92]], 0, 0.3, 0.012);
    d.wire('dark', [[0, 0.12, 0.08], [0, 0.1, 0.32], [0, 0.18, 0.48], [0, 0.5, 0.56], [0, 0.67, 0.56]], 0.05, 9, 3).bb('dark', [0, 0.73, 0.54], [0.16, 0.14, 0.18], 0.01).turned('dark', [[0.03, 0], [0.19, -0.07], [0.2, -0.09], [0.03, -0.03]], [0, 0.74, 0.45], 14);
    d.post('dark', [0, 1.31, 0.02], 0.025, 0.12, 8).vase('dark', [[0.08, 0.05], [0.08, 0.07], [0, 0.07]], [0, 1.31, 0.02], 10);
  });
  return { name: 'radar', group: 'turret', pivot: [0, 1.31, -1.9], axis: [0, 1, 0], parts: d.parts(), gain: Math.PI * 2 };
}
const arc = (r: number, z: number, y: number, n = 13, from = -1, to = 1): V3[] => Array.from({ length: n }, (_, i): V3 => { const a = (from + ((to - from) * i) / (n - 1)) * Q; return [Math.sin(a) * r, y, z + Math.cos(a) * r]; });
function trackingRadar(d: Detailer): void {
  const z = 1.0, foot = (r: number, y: number): V3[] => [[r, y, 0.9], ...arc(r, z, y).reverse(), [-r, y, 0.9]];
  d.skin('paint', [foot(0.5, 0.05), foot(0.6, 0.1), foot(0.62, 0.38), foot(0.6, 0.41)], [0, 0, 1]);
  d.slab('paint', foot(0.6, 0.402).reverse(), 0.012, 0).slab('paint', foot(0.5, 0.05), 0.01, 0);
  d.skin('dark', [foot(0.5, 0.41), foot(0.48, 0.62)], [0, 0, 1]).slab('dark', foot(0.48, 0.614).reverse(), 0.012, 0);
  d.both(() => { d.prism('dark', [[0.95, 0.55], [1.42, 0.55], [1.38, 0.76], [1.24, 0.92], [0.98, 0.92]], 0.4, 0.13, 0.015); d.turned('base', [[0.27, 0.47], [0.27, 0.56], [0.25, 0.59], [0.15, 0.63], [0, 0.645]], [0, 0.76, 1.2], [0, Q, 0], 22).bar('dark', [0.6, 0.76, 1.45], [0.6, 0.76, 1.5], 0.05, 0.2); });
  d.turned('dark', [[0.25, -0.33], [0.25, 0.33]], [0, 0.76, 1.2], [0, Q, 0], 20);
  d.place([0, 0.76, 1.2], [-0.16, 0, 0], () => {
    d.turned('dark', [[0.3, 0], [0.33, 0.2], [0.375, 0.24]], 24).turned('base', [[0.375, 0.23], [0.39, 0.25], [0.39, 0.28], [0.365, 0.3], [0.28, 0.35], [0.15, 0.385], [0, 0.395]], 28);
  });
  d.block('paint', [0, 0.98, 1.02], [0.52, 0.24, 0.36], { top: [0.46, 0.26], ch: 0.02 }); for (let i = 0; i < 7; i++) d.bx('dark', [-0.18 + i * 0.06, 1.225, 1.02], [0.02, 0.016, 0.22]);
}
function roof(d: Detailer): void {
  const oval = (k: number, y: number): V3[] => Array.from({ length: 22 }, (_, i): V3 => { const a = (i / 22) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * 0.32 + c * 0.32 * k, y, -0.25 - s * 0.32 * k]; });
  d.slab('paint', oval(1.22, ROOF), 0.045, 0.01).slab('dark', oval(1.12, ROOF + 0.045), 0.02, 0).slab('paint', oval(1.05, ROOF + 0.062), 0.03, 0.012);
  d.handle([0, ROOF + 0.092, -0.02], 0.24, 0.04); hinge(d, [-0.3, ROOF + 0.09, -0.62], 0.26); hinge(d, [0.3, ROOF + 0.09, -0.62], 0.26);
  d.both(() => {
    d.place([0.44, ROOF, 0.38], [0, 0, 0], () => {
      d.vase('dark', [[0.19, -0.03], [0.19, 0.03], [0.16, 0.04], [0, 0.04]], 18).bb('paint', [0, 0.09, 0], [0.24, 0.14, 0.2], 0.02);
      d.place([0, 0.17, 0.08], [-0.55, 0, 0], () => { d.bb('dark', [0, 0.05, 0], [0.21, 0.2, 0.03], 0.006).pane([0, 0.05, 0.015], 0.13, 0.12, { mat: 'dark', rim: 0.016, depth: 0.014 }); });
    });
    eye(d, [0.7, ROOF, -0.95], Q, 1.5); eye(d, [0.78, ROOF, -1.72], Q, 1.5); d.handle([0.75, ROOF, -0.4], 0.2, [0, Q, 0]);
  });
  d.bb('paint', [0, ROOF + 0.09, -1.15], [0.9, 0.18, 0.3], 0.02); for (const x of [-0.25, 0.25]) latch(d, [x, ROOF + 0.13, -0.995], [Q, 0, 0]);
  d.vase('paint', [[0.27, 0.6], [0.27, 1.16], [0.3, 1.18], [0.3, 1.25], [0.24, 1.27], [0, 1.27]], [0, 0, -2.02], 22);
}
function side(d: Detailer): void {
  const wall = (y: number, z: number, fn: () => void) => d.stand([1.003 - y * 0.069, y, z], [0.998, 0.069, 0], fn, UP);
  wall(0.92, -1.62, () => { d.vase('paint', [[0.17, 0], [0.17, 0.03], [0.155, 0.04], [0, 0.04]], 20).boltRing([0, 0.04, 0], 0.13, 8, 0.014); });
  wall(0.62, -1.38, () => { d.block('paint', [0, 0, 0], [0.05, 0.035, 1.08]); for (const y of [-0.42, 0, 0.48]) d.block('paint', [0, 0.03, y], [0.13, 0.05, 0.07]); });
  wall(0.36, -1.68, () => { d.block('paint', [0, 0, 0], [0.34, 0.035, 0.36], { ch: 0.01 }).bolts([-0.12, 0.035, -0.13], [-0.12, 0.035, 0.13], 3, 0.013).bolts([0.12, 0.035, -0.13], [0.12, 0.035, 0.13], 3, 0.013); });
  d.bb('paint', [1.06, 0.6, -1.62], [0.2, 0.17, 0.2], 0.012).vase('dark', [[0.05, 0.68], [0.05, 0.78], [0.04, 0.79], [0, 0.79]], [1.08, 0, -1.62], 10); aerial(d, [1.08, 0.76, -1.62], 1.9, [0.04, 0, -0.26]);
  d.bb('paint', [0.88, 0.44, -2.37], [0.66, 0.5, 0.5], 0.02).bx('dark', [0.88, 0.66, -2.37], [0.666, 0.006, 0.506]).stand([1.21, 0.44, -2.37], OUT, () => { d.vase('paint', [[0.07, 0], [0.07, 0.02], [0, 0.02]], 12).boltRing([0, 0.02, 0], 0.05, 5, 0.01); }).bb('paint', [0.8, 0.4, -2.1], [0.5, 0.36, 0.1], 0.01);
  d.bb('dark', [1.42, 0.41, 0.62], [0.2, 0.03, 0.74], 0.006).bb('dark', [1.36, 0.3, 0.62], [0.05, 0.2, 0.6], 0.008);
  for (let i = 0; i < 4; i++) d.place([1.43, 0.43, 0.88 - i * 0.175], [0, 0.25, 0], () => {
    d.bb('dark', [0, 0.05, 0], [0.1, 0.1, 0.1], 0.01);
    d.place([0, 0.1, 0.01], [-0.75, 0, 0], () => { d.turned('dark', [[0, -0.08], [0.042, -0.08], [0.048, -0.06], [0.048, 0.03], [0.04, 0.04], [0.04, 0.12], [0.045, 0.125], [0.045, 0.15], [0.03, 0.155], [0, 0.155]], 10); });
  });
  d.stand([1.332, 0.22, 0.18], OUT, () => { d.block('dark', [0, 0, 0], [0.22, 0.012, 0.16], { ch: 0.003 }).handle([0.16, 0, 0], 0.18, [0, Q, 0], 0.04); }, UP);
}
function gun(d: Detailer): void {
  d.turned('dark', [[0.33, 0.9], [0.33, 0.96], [0.27, 0.975], [0.27, 1.02]], [0, 0, 0], [0, Q, 0], 24);
  d.stand([1.602, 0.03, 0.08], OUT, () => { d.block('paint', [0, 0, 0], [0.44, 0.012, 0.23], { ch: 0.004 }).handle([0.12, 0.012, 0], 0.16, [0, Q, 0], 0.035); latch(d, [-0.18, 0.012, 0], [0, 0, 0], 1.2); }, UP);
  d.block('paint', [1.17, 0.31, 0.0], [0.3, 0.05, 0.8], { top: [0.24, 0.6], ch: 0.01 }); hinge(d, [1.33, 0.312, 0], 0.5, [0, Q, 0]);
  d.turned('base', [[0, -0.6], [0.06, -0.6], [0.085, -0.58], [0.085, 0.58], [0.075, 0.6], [0, 0.6]], [1.12, 0.44, 0.0], 14).turned('dark', [[0.074, 0.602], [0, 0.602]], [1.12, 0.44, 0], 12);
  for (const z of [-0.3, 0.3]) d.turned('dark', [[0.09, z - 0.02], [0.09, z + 0.02]], [1.12, 0.44, 0], 14).block('paint', [1.12, 0.35, z], [0.12, 0.05, 0.05], { ch: 0 });
}
function barrel(d: Detailer): void {
  const c: V3 = [GUN, 0, 0];
  d.turned('paint', [[0.125, 1.2], [0.11, 1.34], [0.08, 1.36]], c, 12).turned('dark', [[0.054, 1.3], [0.05, 2.2], [0.046, 2.9], [0.04, 3.3], [0.036, 3.72], [0.032, 3.75], [0.02, 3.75], [0.018, 3.6]], c, 12);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); d.bar('dark', [GUN + u * 0.054, v * 0.054, 1.35], [GUN + u * 0.046, v * 0.046, 2.95], 0.018, 0.016, [u, v, 0], false); d.bar('dark', [GUN + u * 0.07, v * 0.07, 3.26], [GUN + u * 0.07, v * 0.07, 3.74], 0.022, 0.016, [u, v, 0], false); }
  for (const z of [1.55, 2.2, 2.9]) d.turned('dark', [[0.045, z - 0.04], [0.069, z - 0.035], [0.069, z + 0.035], [0.045, z + 0.04]], c, 12);
  for (const z of [3.26, 3.46, 3.71]) d.turned('dark', [[0.066, z - 0.03], [0.083, z - 0.028], [0.083, z + 0.028], [0.066, z + 0.03], [0.066, z - 0.03]], c, 14);
  d.turned('dark', [[0.038, 3.2], [0.076, 3.24]], c, 12).rod('dark', [GUN + 0.045, 0.062, 1.4], [GUN + 0.045, 0.062, 3.24], 0.012, 5);
}
export function gepard(def: GroundDef): VehicleModel {
  const d = model().plates(def.plates);
  d.welds(def.plates, /^(hull_(deck|rear|ufp|side|corner)|turret_(roof|rear|side|quarter))/, 0.026, 0.018);
  gepardHull(d);
  d.on('turret');
  trackingRadar(d); roof(d); d.both(() => { side(d); });
  for (const s of [1, -1]) d.place([s * 0.968, 0.8, 0.2], [0, s * Q, 0], () => { d.place([0, 0, 0], [-0.069, 0, 0], () => { d.digits('58', 0.2, 'white'); }); });
  d.on('gun');
  d.both(() => { gun(d); });
  for (const p of def.plates) if (/^arm_[lr]_(front_out|top_out|rear_out)$/.test(p.id)) { d.panel('paint', p.verts, 0.01, { inset: 0.02, ch: 0.004 }); const n = polyNormal(p.verts), c = centroid(p.verts); for (const v of p.verts) d.stand(across(mid3(v, c, 0.18), n, 0.01, n, 0), n, () => { d.nut([0, 0, 0], 0.012); }); }
  d.on('barrel');
  d.both(() => { barrel(d); });
  return { groups: d.build(), nodes: [searchRadar()], stains: [[1.72, 1.4, -2.9, 0.6], [-1.72, 1.4, -2.9, 0.6], [0, 1.6, -2.8, -0.5]], running: gepardGear() };
}
