import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { M24_CUPOLA, M24_DECK, M24_MANTLET, M24_TURRET } from '../../../../content/ww2/usa/m24.ts';
import { M24_BOW, m24Half, m24Wall } from '../../../../content/ww2/usa/m24hull.ts';
import { plate } from '../../../../content/blueprint.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { plateGeometry, type VehicleModel } from '../../kit.ts';
import { m2 } from '../american.ts';
import { M24_GLACIS, m24Front, m24GlacisY, m24Shield, m24Shoes, onPlane, type Plane } from './m24hull.ts';
import { m24Running, m24Suspension, type M24Gear } from './m24gear.ts';
import { digits, stamp, star } from '../marks.ts';
import { castSkin, Shop, smoothRing } from '../shop.ts';
import { rolled } from '../stow.ts';

const HALF = Math.PI / 2, GEAR: M24Gear = { ahead: 0, step: 0.717, rollers: [1.09, 0.33, -1.05] };
const { roof } = M24_BOW, K = M24_DECK, SLOPE = Math.atan2(K.foot - K.y1, K.step - K.z1);
const PANEL: Plane = [m24Wall(K.side, K.step), [K.x, K.foot, K.step], [K.x, K.y1, K.z1]];

function glacis(s: Shop): void {
  const z = 2.07, y = m24GlacisY(z), oct: [number, number][] = [[0.52, 0.18], [0.52, -0.18], [0.31, -0.375], [-0.31, -0.375], [-0.52, -0.18], [-0.52, 0.18], [-0.31, 0.375], [0.31, 0.375]];
  s.at([0, y, z], [M24_GLACIS, 0, 0], () => {
    s.extrude('hull', 'paint', oct, 0.018, [0, 0.02, 0], [HALF, 0, 0], 0.005);
    oct.forEach(([x, w], i) => { const q = oct[(i + 1) % 8], k = 0.93, n = i % 2 ? 2 : 3; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; s.bolt([(x + (q[0] - x) * t) * k, 0.024, (w + (q[1] - w) * t) * k], [0, 1, 0], 0.016); } });
    s.both(() => { s.handle([0.41, 0.022, 0.08], [0.41, 0.022, -0.08], [0, 1, 0], 0.035, 0.011); });
    stamp(s, 'white', star(0.17), [0, 0.027, 0], [0, 1, 0], [1, 0, 0]);
  });
  s.at([-0.69, 1.155, 2.02], () => {
    s.lathe('hull', 'cast', [[0, -0.44], [0.08, -0.38], [0.13, -0.22], [0.143, 0], [0.145, 0.1], [0.13, 0.105], [0.126, 0.15], [0.105, 0.2], [0.06, 0.235], [0, 0.248]], 26);
    s.rod('dark', [0, 0, 0.22], [0, 0.004, 0.46], 0.03, 10).rod('steel', [0, 0.004, 0.46], [0, 0.006, 0.54], 0.013, 8);
    for (let i = 0; i < 3; i++) for (const k of [1, -1]) s.slab('steel', [k * 0.028, 0.003, 0.3 + i * 0.055], [0.008, 0.02, 0.028]);
  });
}

function sides(s: Shop) {
  const h = m24Half(roof), rz = M24_BOW.roofZ;
  s.both((k) => {
    m24Suspension(s, GEAR);
    m24Shield(s, 0, { ribs: k > 0 ? [1.62, 1.02, -0.16, -0.78, -1.4] : [1.62, 1.02, -0.16, -0.78], seams: [0.95, -0.32, -0.99] });
    s.weld([h, roof, rz], [K.x, K.foot, K.step], 0.01).weld([h, roof, rz], m24Wall(K.side, K.step), 0.011).weld(m24Wall(K.side, K.step), m24Wall(K.edge, K.z1), 0.011).weld(m24Wall(K.edge, K.z1), m24Wall(K.low, K.z1), 0.012);
    onPlane(s, PANEL, 0.8, -1.42, () => {
      s.turn('cast', [[0.1, 0], [0.1, 0.05], [0.07, 0.075], [0, 0.08]], 20).rod('steel', [-0.08, 0.085, 0.05], [0.08, 0.085, -0.05], 0.011, 6).path('paint', [[-0.13, 0, -0.03], [-0.12, 0.05, -0.12], [0, 0.06, -0.17], [0.1, 0.05, -0.15]], 0.014, 5);
    });
    onPlane(s, PANEL, 0.845, -2.06, () => {
      const dome: [number, number][] = [[0.13, 0], [0.142, 0.045], [0.125, 0.085], [0.07, 0.108], [0, 0.114]];
      s.at([0, 0, 0], [0, 0.03, 0], () => { s.turn('cast', dome, 24); }, [1, 1, 1.35]).at([0, 0, 0.14], [0, 0, 0], () => { s.turn('cast', dome, 20); }, [0.72, 0.92, 1.6]);
    });
    for (const z of [-0.72, -0.98]) s.slab('paint', [0.86 - (z + 0.72) * -0.14, 1.47 + (z + 0.72) * 0.05, z], [0.13, 0.03, 0.035], [0, 0, -0.45]);
  });
  s.crate([1.24, 1.255, -0.47], [0.3, 0.13, 0.36]);
  m24Shoes(s, [1.27, 1.255, -1.12], 2);
  m24Shoes(s, [1.27, 1.255, -1.75], 2);
  s.at([-1.24, 1.275, 0.35], () => { s.tool('sledge', [0, 0, 0]).tool('axe', [0.12, 0, 0]); });
  s.cable([[0.99, 1.02, 2.46], [1.1, 1.28, 1.9], [1.12, 1.36, 1.2], [1.12, 1.42, 0.4], [1.11, 1.36, -0.7], [1.08, 1.29, -1.6], [1.05, 1.17, -2.36]], 0.014, false);
}

function deck(s: Shop) {
  s.at([0, roof, 0], () => {
    s.louvres([0, 0.014, -1.1], 1.26, 0.16, 6, [0, 0, 0], 'paint', 0.5).louvres([0, 0.014, -0.8], 1.26, 0.12, 4, [0, 0, 0], 'paint', 0.5);
    s.both(() => {
      s.turn('cast', [[0.09, 0], [0.09, 0.025], [0.06, 0.04], [0, 0.045]], 18, [0.3, 0, -0.945]).rod('steel', [0.24, 0.05, -0.945], [0.36, 0.05, -0.945], 0.01, 5);
      for (const x of [0.02, 0.42]) s.rod('paint', [x, -0.085, K.step - 0.022], [x + 0.12, -0.085, K.step - 0.022], 0.02, 8);
    });
  });
  const c = (K.step + K.z1) / 2, at = (z: number) => (z - c) / Math.cos(SLOPE);
  s.at([0, (K.foot + K.y1) / 2, c], [-SLOPE, 0, 0], () => {
    s.louvres([0, 0.012, at(-2.08)], 1.2, 0.46, 15, [0, 0, 0], 'paint', 0.5);
    for (const x of [-0.2, 0.2]) s.slab('paint', [x, 0.035, at(-2.08)], [0.025, 0.014, 0.46]);
    s.slab('paint', [0, 0.004, at(-1.54)], [1.3, 0.02, 0.54], 0.006);
    s.both(() => {
      s.handle([0.5, 0.012, at(-1.42)], [0.5, 0.012, at(-1.56)], [0, 1, 0], 0.035).turn('steel', [[0.03, 0.01], [0.03, 0.03], [0, 0.035]], 12, [0.52, 0, at(-1.74)]).rod('steel', [0.52, 0.03, at(-1.74)], [0.7, 0.035, at(-1.74)], 0.01, 6);
      for (const x of [0.2, 0.36]) s.slab('paint', [x, 0.02, at(-1.73)], [0.09, 0.016, 0.02]);
      s.bolts([0.65, 0.004, at(-1.84)], [0.65, 0.004, at(-2.32)], 5, [0, 1, 0], 0.012);
    });
  });
}

function rear(s: Shop) {
  s.weld([-m24Half(K.low), K.low, K.z1 - 0.003], [m24Half(K.low), K.low, K.z1 - 0.003], 0.012).weld([-K.x, K.y1, K.z1], [K.x, K.y1, K.z1], 0.012);
  s.at([0, 1.02, K.z1 - 0.07], [HALF, 0, 0], () => { s.mesh([0, 0, 0], 1.06, 0.15, 14, 3, [Math.PI, 0, 0]); });
  s.slab('paint', [0, 1.11, K.z1 - 0.06], [1.12, 0.012, 0.13]).slab('paint', [0, 0.93, K.z1 - 0.05], [1.12, 0.012, 0.1]);
  for (const x of [-0.56, 0, 0.56]) s.slab('paint', [x, 1.02, K.z1 - 0.065], [0.03, 0.2, 0.14]);
  rolled(s, [0, 1.215, K.z1 - 0.13], 1.12, 0.09, [0, 0, 0], 'tarp', 3);
  s.rod('wood', [-0.85, 0.85, K.z1 - 0.05], [0.8, 0.85, K.z1 - 0.05], 0.018, 7).rod('dark', [0.55, 0.85, K.z1 - 0.05], [0.8, 0.85, K.z1 - 0.05], 0.032, 9);
  s.both((k) => {
    s.lathe('hull', 'cast', [[0.1, -0.02], [0.088, 0.03], [0.09, 0.1], [0.082, 0.11], [0.076, 0.09], [0, 0.085]], [0.87, 1.06, K.z1], [0, Math.PI, 0], 20).slab(k > 0 ? 'redlamp' : 'lens', [0.87, 1.075, K.z1 - 0.09], [0.08, 0.035, 0.012]).slab('dark', [0.87, 1.03, K.z1 - 0.088], [0.06, 0.018, 0.012]);
    s.at([0.55, 0.62, K.end - 0.16], [-0.73, Math.PI, 0], () => { s.slab('cast', [0, 0, 0.02], [0.1, 0.17, 0.09], 0.02).shackle([0, -0.03, 0.06], [0, 0, 0], 1.05); });
    s.handle([0.55, 0.8, K.z1 + 0.05], [0.78, 0.8, K.z1 + 0.05], [0, -0.5, -0.85], 0.07, 0.011);
  });
  s.at([0, 0.6, K.end - 0.13], [0, Math.PI, 0], () => { s.slab('cast', [0, 0, 0.04], [0.28, 0.17, 0.05], [-0.73, 0, 0], 0.02).slab('steel', [0, 0.01, 0.14], [0.13, 0.11, 0.16], 0.025).rod('steel', [0, -0.08, 0.2], [0, 0.1, 0.2], 0.022, 9); });
}

function cupola(s: Shop) {
  s.at(M24_CUPOLA.at, () => {
    s.turn('cast', [[0.415, -0.02], [0.405, 0.02], [0.375, 0.04], [0.29, 0.125], [0.275, 0.145], [0.262, 0.15]], 40);
    for (let i = 0; i < 6; i++) s.at([0, 0, 0], [0, (i / 6) * Math.PI * 2, 0], () => {
      s.slab('cast', [0, 0.075, 0.333], [0.25, 0.085, 0.02], [-0.79, 0, 0], 0.01).slab('lens', [0, 0.08, 0.341], [0.185, 0.038, 0.014], [-0.79, 0, 0]);
    });
    s.turn('paint', [[0.268, 0.145], [0.268, 0.165], [0.25, 0.175], [0.215, 0.18], [0.18, 0.205], [0, 0.218]], 34);
    s.slab('paint', [0, 0.222, 0.07], [0.19, 0.03, 0.08], 0.008).handle([-0.07, 0.21, -0.05], [0.07, 0.21, -0.05], [0, 1, 0], 0.035);
    s.rod('cast', [-0.2, 0.135, -0.35], [0.2, 0.135, -0.35], 0.038, 12);
    for (const x of [-0.14, 0.14]) s.slab('cast', [x, 0.16, -0.29], [0.05, 0.05, 0.14], [0.25, 0, 0], 0.015).slab('cast', [x * 1.25, 0.08, -0.35], [0.05, 0.12, 0.08], 0.015);
  });
}

/** The cast shield: a hard edge across the face, square sides with a tight roll that run back to the turret. */
function shield(): THREE.BufferGeometry {
  const W = 0.46, ROLL = 0.075, cols: [number, number][] = [[1, 1]];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * HALF; cols.push([1 - (ROLL / W) * (1 - Math.cos(a)), 1 - Math.sin(a)]); }
  for (const u of [0.6, 0.3, 0]) cols.push([u, 0]);
  const half = cols.slice(1), row = [...half, ...half.slice(0, -1).reverse().map(([u, d]): [number, number] => [-u, d])];
  const P = M24_MANTLET, prof: [number, number][] = [];
  P.forEach((p, i) => {
    const a = P[i - 1], b = P[i + 1];
    if (!a || !b) { prof.push(p); return; }
    const k = 0.018, toward = (q: readonly [number, number]): [number, number] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * k) / l, p[1] + ((q[1] - p[1]) * k) / l]; };
    prof.push(toward(a), toward(b));
  });
  const face = prof.map(([y, z]) => row.map(([u, d]): V3 => [u * W, 0.02 + (y - 0.02) * (1 - 0.13 * d), z - Math.min(ROLL, z + 0.04) * d - (1 - Math.abs(u) < 0.5 ? 0.02 * Math.abs(u) : 0)]));
  const side = (k: 0 | 1): V3[][] => { const edge = face.map((r) => r[k ? r.length - 1 : 0]!), back = edge.map((p): V3 => [p[0], p[1], Math.min(p[2], -0.02)]); return k ? [edge, back] : [back, edge]; };
  const pos: number[] = [], idx: number[] = [], grid = (g: V3[][]) => {
    const at = pos.length / 3, n = g[0]!.length;
    for (const r of g) for (const p of r) pos.push(...p);
    for (let r = 0; r + 1 < g.length; r++) for (let c = 0; c + 1 < n; c++) { const q = at + r * n + c; idx.push(q, q + 1, q + n + 1, q, q + n + 1, q + n); }
  };
  const turned = (g: V3[][]): V3[][] => g[0]!.map((_, c) => g.map((r) => r[c]!));
  grid(turned(face));
  for (const k of [0, 1] as const) grid(side(k));
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function turret(s: Shop) {
  const STEPS = 4, ends = [0, 6, 7, 13], fine = M24_TURRET.map((r) => smoothRing(ringOf(r), STEPS, ends)), n = fine[0]!.length, end = 6 * STEPS, right = 7 * STEPS;
  const lower = castSkin(fine.slice(0, 3), 1, 1), upper = castSkin(fine.slice(2), 1, 2), top = fine.at(-1)!, side = (p: V3) => p[2] < 0.5;
  s.add('turret', 'cast', lower).add('turret', 'cast', upper);
  for (let i = 0; i < end; i++) {
    const [p, q] = [i, i + 1].map((j) => [top[j]!, top[13 * STEPS - j]!]) as [V3[], V3[]];
    s.add('turret', 'paint', plateGeometry([plate('', 'turret', [p[0]!, q[0]!, q[1]!, p[1]!], { mm: 0 }, [0, 0, 0])], 0));
  }
  for (const j of [end, right, 2 * STEPS, 11 * STEPS]) s.weld(fine[2]![j]!, fine[3]![j]!, 0.01).weld(fine[3]![j]!, fine[4]![j]!, 0.01).weld(fine[4]![j]!, top[j]!, 0.01);
  for (let i = 0; i < n; i++) { const [p, q] = [top[i]!, top[(i + 1) % n]!]; if (side(p) && side(q) && i !== end) s.rod('weld', p, q, 0.008, 5); }
  s.turn('steel', [[0.8, 0.002], [0.79, 0.014], [0.74, 0.016]], 32);
  s.slab('cast', [0, 0.525, 0.8], [0.8, 0.055, 0.16], [0.3, 0, 0], 0.02);
  cupola(s);
  s.leaf('paint', [[-0.67, 0.71, 0.03], [-0.13, 0.71, 0.03], [-0.09, 0.71, -0.57], [-0.54, 0.71, -0.57]], 0.034);
  for (const x of [-0.6, -0.4, -0.2]) s.rod('paint', [x - 0.045, 0.715, 0.05], [x + 0.045, 0.715, 0.05], 0.024, 8).slab('paint', [x, 0.71, 0.01], [0.07, 0.012, 0.09], 0.004);
  s.handle([-0.45, 0.71, -0.42], [-0.47, 0.71, -0.3], [0, 1, 0], 0.035).turn('steel', [[0.035, 0.71], [0.03, 0.735], [0, 0.74]], 12, [-0.18, 0, -0.45]);
  s.turn('cast', [[0.11, 0.685], [0.105, 0.72], [0.075, 0.735], [0, 0.74]], 24, [-0.28, 0, 0.19]);
  s.at([-0.5, 0.615, 0.6], [0.4, 0, 0], () => { s.turn('cast', [[0.075, -0.02], [0.075, 0.025], [0.05, 0.035], [0.045, 0.08], [0, 0.085]], 16); }, [1, 1, 1.35]);
  s.at([0.42, 0.62, 0.55], [0.4, 0, 0], () => { s.turn('cast', [[0.115, -0.02], [0.115, 0.02], [0, 0.03]], 22); }, [1.45, 1, 1]).scope([0.42, 0.62, 0.55], 0, [0.19, 0.1, 0.13], 'cast').slab('paint', [0.3, 0.74, 0.3], [0.02, 0.1, 0.034]);
  s.at([-0.12, 1.2, -0.72], () => { m2(s, 1.0); });
  for (const [x, z] of [[-0.3, -0.56], [0.06, -0.56], [-0.12, -0.92]] as const) s.rod('paint', [x, 0.6, z], [-0.12, 0.95, -0.72], 0.02, 7).slab('paint', [x, z < -0.8 ? 0.595 : 0.7, z], [0.09, 0.02, 0.07]);
  s.both((k) => {
    s.eye([0.715, 0.55, 0.55], [0, 0.9, 0.35], 0.055, 0.017, 'cast').eye([0.62, 0.3, -0.97], [0, -0.25, 0.3], 0.055, 0.017, 'cast');
    s.at([0.742, 0.32, 0.8], [-0.2, 0.75, 0], () => { s.lathe('turret', 'cast', [[0.068, -0.05], [0.068, 0.006], [0.06, 0.012], [0.052, 0.006], [0, 0.006]], 22); }, [1.4, 0.8, 1]);
    if (k < 0) s.at([0.72, 0.37, -0.52], [0, 0.31, -0.42 - HALF], () => {
      s.slab('cast', [0, 0.012, 0], [0.31, 0.04, 0.3], 0.018).slab('paint', [0.02, 0.04, 0], [0.22, 0.034, 0.23], 0.014).rod('paint', [-0.125, 0.045, -0.1], [-0.125, 0.045, 0.1], 0.022, 8);
    });
  });
  const B: V3[] = [[0.595, 0.195, -1.03], [0.49, 0.205, -1.435], [-0.49, 0.205, -1.435], [-0.595, 0.195, -1.03]], T: V3[] = [[0.452, 0.548, -1.03], [0.37, 0.415, -1.435], [-0.37, 0.415, -1.435], [-0.452, 0.548, -1.03]];
  s.add('turret', 'paint', plateGeometry([B, T, ...B.map((p, i) => [p, B[(i + 1) % 4]!, T[(i + 1) % 4]!, T[i]!])].map((v) => plate('', 'turret', v, { mm: 0 }, [0, 0.33, -1.2])), 0.01));
  s.at([0, 0.487, -1.235], [-0.318, 0, 0], () => { s.slab('paint', [0, 0, 0], [0.76, 0.012, 0.4], 0.004); for (const x of [-0.25, 0, 0.25]) s.rod('paint', [x - 0.05, 0.012, 0.2], [x + 0.05, 0.012, 0.2], 0.018, 7); });
  s.slab('steel', [0, 0.37, -1.445], [0.06, 0.12, 0.02], 0.005).slab('dark', [0, 0.33, -1.455], [0.03, 0.05, 0.02]);
  s.slab('paint', [0.76, 0.36, -0.84], [0.24, 0.034, 0.16], [0, 0.3, 0], 0.008).turn('dark', [[0.045, 0.375], [0.05, 0.42], [0.035, 0.46], [0.035, 0.56], [0, 0.57]], 12, [0.82, 0, -0.86]).whip([0.82, 0.55, -0.86], 1.7, 0.06);
  s.rod('paint', [0.62, 0.66, 0.24], [0.62, 0.82, 0.24], 0.017, 6).lamp([0.62, 0.87, 0.26], 0.075);
  for (const k of [1, -1]) {
    stamp(s, 'white', star(0.155), [k * 0.88, 0.4, k > 0 ? 0.1 : 0.24], [k, 0.42, 0], [0, 0, -k], upper, 0.007);
    if (k > 0) stamp(s, 'white', digits('31', 0.2), [k * 0.8, 0.42, -0.36], [k, 0.4, -0.3], [-0.3, 0, -k], upper, 0.007);
    else stamp(s, 'white', digits('31', 0.2), [k * 0.84, 0.42, -0.14], [k, 0.4, -0.2], [-0.2, 0, -k], upper, 0.007);
  }
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shield());
    s.lathe('gun', 'cast', [[0.17, 0.27], [0.13, 0.318], [0.1, 0.36], [0.088, 0.41], [0.086, 0.585], [0.078, 0.595], [0.06, 0.6]], 28);
    s.lathe('gun', 'cast', [[0.055, 0.25], [0.052, 0.325], [0.03, 0.33], [0.028, 0.31], [0, 0.31]], [-0.28, -0.1, 0], 16).rod('dark', [-0.28, -0.1, 0.3], [-0.28, -0.1, 0.42], 0.02, 9);
    s.lathe('gun', 'cast', [[0.092, 0.24], [0.088, 0.315], [0.07, 0.325], [0.06, 0.3], [0.045, 0.3], [0.042, 0.335], [0.03, 0.335]], [0.275, 0.115, 0], 22).lathe('gun', 'lens', [[0.032, 0.33], [0, 0.33]], [0.275, 0.115, 0], 12);
    s.both(() => { s.eye([0.27, 0.3, 0.07], [0, 0, 0], 0.045, 0.015, 'cast'); });
  });
  s.lathe('barrel', 'paint', [[0.064, 0.56], [0.062, 0.7], [0.053, muzzle - 0.14], [0.053, muzzle - 0.135], [0.06, muzzle - 0.13], [0.06, muzzle - 0.006], [0.054, muzzle], [0.0375, muzzle]], 26);
  s.lathe('barrel', 'dark', [[0.0375, muzzle - 0.001], [0.0375, muzzle - 0.3], [0, muzzle - 0.3]], 14);
}

export function buildM24(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  m24Front(s, 0);
  glacis(s);
  sides(s);
  deck(s);
  rear(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[0, 1.0, -2.55, 0.45], [0, 1.85, 3.1, 0.24], [0.8, 1.42, -1.5, -0.25]],
    running: m24Running(GEAR),
  };
}
