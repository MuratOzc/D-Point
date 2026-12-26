import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { M26_CUPOLA, M26_HULL, M26_MANTLET, M26_TURRET } from '../../../../content/ww2/usa/m26.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel, WheelSpot } from '../../kit.ts';
import { baggage, guardedLamp, m2, visionCupola } from '../american.ts';
import { brake } from '../german.ts';
import { digits, stamp, star } from '../marks.ts';
import { row, sprocket, swingArm, twinWheel, usLink } from '../running.ts';
import { castSkin, crown, shieldSkin, Shop } from '../shop.ts';
import { bag, helmet, pillow, rolled } from '../stow.ts';

const H = M26_HULL, L = H.half, HALF = Math.PI / 2, RIM = 1.755, FENDER = 1.335;
const GLACIS = Math.atan2(H.roof - H.edge, H.nose - H.brow), glacisY = (z: number) => H.edge + (H.nose - z) * Math.tan(GLACIS);
const SLOPE = Math.atan2(H.roof - H.tail, H.step - H.tailZ);
const AXLE = 0.39, R = 0.33, STEP = 0.7475, Z0 = 1.87, ARM: [number, number] = [0.13, 0.34], ROLLERS = [1.375, 0.65, -0.08, -0.82, -1.57];
const IDLER: WheelSpot = { y: 0.875, z: 2.43, r: 0.32 }, DRIVE: WheelSpot = { y: 0.74, z: -2.66, r: 0.289 };

function hump() {
  const foot: [number, number][] = [[H.roof, 1.46], [H.roof, 1.6], [H.roof, 1.8], [H.roof, H.brow], ...[2.1, 2.24, 2.38, 2.5].map((z): [number, number] => [glacisY(z), z])], ridge: [number, number][] = [[H.roof, 1.46], [1.65, 1.56], [1.665, 1.8], [1.66, 2.04], [1.6, 2.2], [1.44, 2.31], [1.22, 2.41], [glacisY(2.5), 2.5]];
  const nu = 16, nv = (foot.length - 1) * 2, a = new THREE.SplineCurve(ridge.map((p) => new THREE.Vector2(...p))), pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    const i = Math.min(foot.length - 2, Math.floor(j / 2)), t = j / 2 - i, b = [0, 1].map((k) => foot[i][k] * (1 - t) + foot[i + 1][k] * t), top = a.getPoint(j / nv), wide = 0.5 - 0.1 * (j / nv);
    for (let k = 0; k <= nu; k++) {
      const u = (k / nu) * 2 - 1, q = Math.min(1, Math.max(0, (1 - Math.abs(u)) / 0.55)), w = q * q * (3 - 2 * q);
      pos.push(u * wide, b[0] + (top.x - b[0]) * w - 0.004, b[1] + (top.y - b[1]) * w);
    }
  }
  for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const p = j * (nu + 1) + k, q = p + nu + 1; idx.push(p, q + 1, p + 1, p, q, q + 1); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bow(s: Shop) {
  s.weld([-L, H.edge, H.nose + 0.004], [L, H.edge, H.nose + 0.004], 0.016).weld([-L, H.roof, H.brow], [L, H.roof, H.brow], 0.013);
  s.add('hull', 'cast', hump());
  s.at([-0.66, glacisY(2.35), 2.35], () => {
    s.at([0, -0.02, 0], [GLACIS, 0, 0], () => { s.add('hull', 'cast', pillow([0.36, 0.28, 0.42], 0.9, 0, 1, 18, 10)); });
    s.lathe('hull', 'cast', [[0.13, 0.08], [0.125, 0.17], [0.085, 0.22], [0.035, 0.23]], [0, 0.03, 0], 20).rod('dark', [0, 0.03, 0.2], [0, 0.035, 0.46], 0.022, 9).rod('steel', [0, 0.035, 0.46], [0, 0.036, 0.52], 0.012, 7);
  });
  s.both((k) => {
    guardedLamp(s, [0.9, glacisY(2.14), 2.14], GLACIS, k > 0);
    s.eye([0.98, glacisY(2.34) + 0.02, 2.34], [GLACIS, 0, 0], 0.05, 0.017);
    for (const x of [0.3, 0.42]) s.slab('cast', [x, 0.98, 2.66], [0.035, 0.17, 0.14], [-0.3, 0, 0], 0.012);
    s.rod('steel', [0.27, 0.99, 2.7], [0.45, 0.99, 2.7], 0.022, 8).shackle([0.36, 0.95, 2.7], [0.5, 0, 0], 0.95);
    s.weld([L, H.edge, H.nose], [L, H.roof, H.brow], 0.014).weld([L, H.roof, H.brow], [L, H.roof, H.step], 0.011).weld([L, H.roof, H.step], [L, H.tail, H.tailZ], 0.011);
    s.at([0.69, H.roof, 1.7], () => {
      s.turn('cast', [[0.285, 0], [0.285, 0.03], [0.26, 0.05], [0, 0.055]], 28).slab('cast', [0, 0.02, 0], [0.62, 0.02, 0.5], 0.008);
      s.scope([0, 0.05, 0.1], 0, [0.2, 0.08, 0.13]).handle([-0.14, 0.052, -0.12], [0.02, 0.052, -0.12], [0, 1, 0], 0.03).turn('paint', [[0.06, 0], [0.055, 0.06], [0, 0.07]], 14, [0.25, 0, -0.25]).path('paint', [[0.02, 0.05, -0.2], [0.14, 0.08, -0.27], [0.25, 0.05, -0.25]], 0.028, 7);
      s.path('paint', [[-0.26, 0.01, 0.27], [-0.26, 0.1, 0.27], [0.28, 0.1, 0.27], [0.28, 0.01, 0.27]], 0.01, 5, 0.1, 2);
    });
    s.scope([0.3, H.roof - 0.01, 1.84], 0, [0.17, 0.08, 0.12], 'cast');
  });
  s.turn('cast', [[0.15, 0], [0.145, 0.03], [0.1, 0.06], [0, 0.07]], 20, [0, H.roof, 1.64]);
}

function sides(s: Shop) {
  const bend = (a: [number, number], b: [number, number], c: [number, number], n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
  const nose = bend([2.46, FENDER], [2.92, 1.33], [3.04, 0.91], 5), rump = bend([-2.36, FENDER], [-3.02, 1.27], [-3.19, 0.776], 5), top = [...[...rump].reverse(), ...nose], low: [number, number][] = [[1.36, 1.1], [-1.71, 1.1]];
  s.both((k) => {
    for (const line of [nose, rump]) s.guard('paint', line.filter((_, i) => i % 2 === 0 || i === 5), L, RIM);
    s.slab('paint', [(L + RIM) / 2, FENDER - 0.005, 0.05], [RIM - L, 0.01, 4.82]);
    s.leaf('paint', [...low, ...top].map(([z, y]): V3 => [RIM, y, z]).reverse(), 0.009);
    s.block('paint', [RIM + 0.006, FENDER - 0.02, 0.05], [0.012, 0.04, 4.82], 'XYy', { Y: 0.5 }).bolts([RIM + 0.012, FENDER - 0.02, 2.4], [RIM + 0.012, FENDER - 0.02, -2.3], 14, [1, 0, 0], 0.012);
    for (const z of [1.36, -0.15, -1.71]) s.block('paint', [RIM + 0.006, 1.215, z], [0.012, 0.23, 0.05], 'XZz').bolts([RIM + 0.012, 1.29, z], [RIM + 0.012, 1.14, z], 3, [1, 0, 0], 0.011);
    for (const [a, b] of [[1.58, 0.81], [0.78, -1.07], [-1.1, -2.24]] as const) {
      const c = (a + b) / 2, l = a - b;
      s.slab('paint', [1.35, 1.44, c], [0.54, 0.2, l], 0.012).slab('paint', [1.35, 1.546, c], [0.56, 0.014, l + 0.015], 0.005);
      for (const z of [a - 0.16, b + 0.16]) s.handle([1.52, 1.553, z - 0.06], [1.52, 1.553, z + 0.06], [0, 1, 0], 0.028).rod('paint', [1.09, 1.555, z - 0.05], [1.09, 1.555, z + 0.05], 0.018, 6).block('dark', [1.625, 1.49, z], [0.014, 0.08, 0.035], 'XYyZz');
    }
    s.at([L + 0.09, 1.38, 1.9], () => { s.slab('paint', [0.16, 0, 0], [0.3, 0.09, 0.4], 0.012); });
    for (let i = 0; i < 6; i++) {
      const z = Z0 - i * STEP;
      s.spin('base', [[0.13, 0], [0.125, 0.07], [0.08, 0.1], [0, 0.1]], 16, [L, AXLE + ARM[0], z + ARM[1]]);
      s.slab('base', [1.13, 0.86, z], [0.13, 0.14, 0.13], 0.03);
      if (i < 2 || i > 3) { const d = i < 2 ? -1 : 1; s.rod('base', [1.15, 0.64, z + d * 0.1], [1.15, 0.96, z + d * 0.29], 0.042, 9).rod('steel', [1.15, 0.5, z + d * 0.02], [1.15, 0.64, z + d * 0.1], 0.022, 7); }
    }
    for (const z of ROLLERS) s.slab('base', [1.13, 0.98, z], [0.16, 0.09, 0.1], 0.015);
    s.spin('cast', [[0.28, 0], [0.27, 0.08], [0.18, 0.12], [0, 0.12]], 22, [L - 0.05, DRIVE.y, DRIVE.z]).slab('cast', [1.1, 0.72, 2.24], [0.12, 0.15, 0.42], [-0.35, 0, 0], 0.03);
    if (k > 0) s.at([1.62, FENDER + 0.03, 0], () => { s.tool('bar', [0.06, 0, 1.0]); });
  });
  rolled(s, [-1.68, 1.45, -0.2], 2.3, 0.1, [0, HALF, 0], 'net', 5);
  rolled(s, [1.38, 1.645, 0.1], 1.1, 0.095, [0, HALF, 0], 'tarp', 3);
}

function deck(s: Shop) {
  s.both(() => {
    s.at([0.54, H.roof, -1.02], () => {
      s.slab('paint', [0, 0.018, 0], [0.98, 0.036, 1.04], 0.01).louvres([0, 0.046, 0], 0.86, 0.92, 13, [0, 0, 0], 'paint', 0.5).slab('paint', [0, 0.072, 0], [0.025, 0.012, 0.92]);
      for (const z of [-0.32, 0.32]) s.rod('paint', [0.5, 0.04, z - 0.06], [0.5, 0.04, z + 0.06], 0.026, 8);
      s.handle([-0.44, 0.06, -0.08], [-0.44, 0.06, 0.08], [0, 1, 0], 0.035);
    });
    s.turn('cast', [[0.1, 0], [0.1, 0.045], [0.07, 0.07], [0, 0.075]], 18, [0.9, H.roof, -0.4]);
    s.eye([0.98, H.roof - 0.02, -1.86], [0, 0, 0], 0.05, 0.017);
  });
  s.slab('paint', [0, H.roof + 0.014, -1.65], [2.1, 0.028, 0.18], 0.008).bolts([-1, H.roof + 0.028, -1.65], [1, H.roof + 0.028, -1.65], 11, [0, 1, 0]);
  const c = (H.step + H.tailZ) / 2, at = (z: number) => (z - c) / Math.cos(SLOPE);
  s.at([0, (H.roof + H.tail) / 2, c], [-SLOPE, 0, 0], () => {
    s.slab('paint', [0, 0.012, at(-1.98)], [2.06, 0.024, 0.4], 0.008).turn('cast', [[0.13, 0.02], [0.13, 0.045], [0.08, 0.07], [0, 0.075]], 20, [0, 0, at(-2.0)]).slab('paint', [0, 0.03, at(-2.62)], [0.17, 0.05, 0.82], 0.012);
    s.both(() => {
      s.louvres([0.49, 0.02, at(-2.61)], 0.74, 0.73, 13, [0, 0, 0], 'paint', 0.5).slab('paint', [0.49, 0.046, at(-2.61)], [0.03, 0.014, 0.73]);
      for (const z of [-2.4, -2.82]) s.rod('paint', [0.1, 0.05, at(z) - 0.05], [0.1, 0.05, at(z) + 0.05], 0.024, 7).slab('paint', [0.94, 0.03, at(z)], [0.12, 0.06, 0.1], 0.012);
    });
    s.tool('shovel', [0.55, 0.05, at(-1.98)], [0, HALF, 0]).tool('axe', [-0.55, 0.05, at(-1.98)], [0, -HALF, 0]);
  });
}

function rear(s: Shop) {
  const face = (y: number) => H.lowZ + ((y - H.low) / (H.tail - H.low)) * (H.tailZ - H.lowZ);
  s.weld([-L, H.tail, H.tailZ], [L, H.tail, H.tailZ], 0.013).weld([-L, H.low, H.lowZ - 0.003], [L, H.low, H.lowZ - 0.003], 0.013);
  s.at([0, 1.13, face(1.13)], [0, Math.PI, 0], () => {
    s.slab('cast', [0, 0.06, 0.06], [0.34, 0.26, 0.14], 0.05).slab('rust', [0, 0.05, 0.15], [0.32, 0.17, 0.08], 0.045).slab('dark', [0, 0.05, 0.192], [0.24, 0.1, 0.006], 0.03);
    for (const x of [-0.25, 0.25]) s.slab('cast', [x, 0.2, 0.05], [0.05, 0.12, 0.12], 0.015);
    s.path('paint', [[-0.25, 0.2, 0.09], [-0.18, 0.4, 0.13], [0, 0.46, 0.14], [0.18, 0.4, 0.13], [0.25, 0.2, 0.09]], 0.026, 8, 0.4);
    s.path('steel', [[0.62, -0.14, 0.05], [0.68, 0.1, 0.05], [0.42, 0.22, 0.09], [0, 0.27, 0.12], [-0.42, 0.22, 0.09], [-0.68, 0.1, 0.05], [-0.58, -0.16, 0.05], [-0.2, -0.24, 0.05], [0.24, -0.2, 0.05]], 0.016, 6, 0.4, 5);
    s.slab('cast', [0, -0.27, 0.06], [0.34, 0.16, 0.08], 0.025).slab('steel', [0, -0.27, 0.15], [0.13, 0.11, 0.17], 0.025).rod('steel', [0, -0.37, 0.22], [0, -0.17, 0.22], 0.022, 8);
    s.both((k) => {
      for (const x of [0.5, 0.62]) s.slab('cast', [x, -0.24, 0.07], [0.035, 0.16, 0.13], 0.012);
      s.rod('steel', [0.47, -0.24, 0.1], [0.65, -0.24, 0.1], 0.022, 8).shackle([0.56, -0.28, 0.1], [0.3, 0, 0], 0.95);
      s.lamp([0.88, 0.12, 0.08], 0.055, [0, 0, 0]).slab(k > 0 ? 'lens' : 'redlamp', [0.88, 0.12, 0.13], [0.05, 0.022, 0.006]).path('paint', [[0.8, 0.02, 0], [0.8, 0.12, 0.15], [0.96, 0.12, 0.15], [0.96, 0.02, 0]], 0.009, 5, 0.1, 2);
    });
    s.slab('paint', [0.42, 0.02, 0.06], [0.16, 0.24, 0.11], 0.012);
  });
}

function shoe(s: Shop, c: V3) {
  s.at(c, () => {
    for (const k of [1, -1]) s.block('track', [k * 0.125, 0, 0], [0.22, 0.045, 0.125], 'XxYZz').block('track', [k * 0.125, 0.03, 0], [0.22, 0.022, 0.032], 'XxYZz', { Y: 0.2 }, [0, k * 0.42, 0]);
    for (const z of [0.045, -0.045]) s.rod('steel', [-0.29, 0, z], [0.29, 0, z], 0.015, 6);
    for (const x of [-0.28, 0, 0.28]) s.block('track', [x, 0, 0], [0.05, 0.05, 0.14], 'XxYZz');
  });
}
function turret(s: Shop) {
  const rings = M26_TURRET.map(ringOf), shell = castSkin([...rings, ...crown(rings[3], 0.025, [0.86, 0.5, 0.02])], 3, 3);
  s.add('turret', 'cast', shell);
  s.turn('steel', [[0.92, -0.002], [0.91, 0.06]], 40);
  visionCupola(s, M26_CUPOLA.at, 0.375, M26_CUPOLA.h);
  s.at([0.45, 0.94, -0.4], () => {
    s.turn('cast', [[0.33, -0.03], [0.325, 0.02], [0.3, 0.04], [0.27, 0.045]], 26).turn('paint', [[0.265, 0.03], [0.265, 0.06], [0.23, 0.075], [0, 0.08]], 24);
    for (const x of [-0.09, 0.09]) s.rod('paint', [x, 0.085, -0.2], [x, 0.085, 0.12], 0.018, 7);
    s.handle([-0.06, 0.08, 0.17], [0.06, 0.08, 0.17], [0, 1, 0], 0.03).rod('paint', [-0.14, 0.06, -0.28], [0.14, 0.06, -0.28], 0.026, 8);
  });
  s.scope([-0.6, 0.9, 0.24], 0, [0.2, 0.09, 0.15], 'cast').scope([0.68, 0.9, 0.08], 0, [0.18, 0.08, 0.13], 'cast').slab('paint', [-0.3, 1.02, 0.42], [0.012, 0.1, 0.03]);
  s.turn('cast', [[0.13, -0.03], [0.13, 0.035], [0.1, 0.06], [0, 0.07]], 20, [-0.18, 0.95, -1.28]).turn('cast', [[0.1, -0.03], [0.1, 0.03], [0, 0.05]], 16, [0.42, 0.94, -1.0]);
  s.at([0.12, 1.34, -0.92], () => { m2(s, 1.0); });
  s.turn('cast', [[0.09, -0.03], [0.085, 0.04], [0.045, 0.07], [0.04, 0.18]], 14, [0.12, 0.95, -0.92]);
  s.both((k) => {
    s.eye([0.62, 0.86, 0.6], [0, 0.6, 0], 0.05, 0.017).eye([0.58, 0.9, -1.28], [0, -0.5, 0], 0.05, 0.017);
    if (k > 0) {
      for (let i = 0; i < 3; i++) s.at([1.12, 0.3 + i * 0.18, 0.14], [0, -0.03, -HALF], () => { s.at([0, 0, 0], [0, HALF, 0], () => { shoe(s, [0, 0, 0]); }); });
      for (const z of [0.36, -0.08]) s.slab('paint', [1.13, 0.48, z], [0.03, 0.56, 0.035]);
      s.at([1.045, 0.52, -0.66], [0, 0.12, -HALF + 0.08], () => { s.turn('cast', [[0.17, -0.03], [0.165, 0.02], [0.14, 0.035], [0.13, 0.05], [0, 0.055]], 22).rod('cast', [-0.03, 0.03, -0.2], [0.13, 0.03, -0.2], 0.024, 8); });
    } else {
      s.path('paint', [[1.03, 0.3, 0.38], [1.26, 0.3, 0.34], [1.3, 0.3, -0.42], [1.04, 0.3, -0.5]], 0.012, 5, 0.05, 3).path('paint', [[1.0, 0.5, 0.38], [1.26, 0.5, 0.34], [1.3, 0.5, -0.42], [1.02, 0.5, -0.5]], 0.012, 5, 0.05, 3);
      for (const z of [0.2, -0.04, -0.28]) s.rod('paint', [1.27, 0.3, z], [1.27, 0.5, z], 0.009, 5);
      bag(s, [1.17, 0.29, 0.17], [0.34, 0.27, 0.19], [0, HALF, 0], 'tan');
      bag(s, [1.18, 0.29, -0.22], [0.36, 0.25, 0.19], [0, HALF + 0.05, 0], 'tarp');
    }
  });
  s.at([0, 0.5, -1.74], () => {
    s.path('paint', [[-0.46, -0.1, 0.06], [-0.46, -0.12, -0.26], [0.46, -0.12, -0.26], [0.46, -0.1, 0.06]], 0.011, 5, 0.02, 3).path('paint', [[-0.46, 0.1, 0.06], [-0.46, 0.1, -0.26], [0.46, 0.1, -0.26], [0.46, 0.1, 0.06]], 0.011, 5, 0.02, 3);
    baggage(s, [0, -0.12, -0.12], 0.84, 6);
  });
  s.whip([-0.42, 0.92, -1.42], 1.8, 0.07).whip([0.36, 0.92, -1.46], 1.5, 0.05);
  s.rod('paint', [0.05, 0.93, 0.34], [0.05, 1.08, 0.34], 0.014, 6).lamp([0.05, 1.13, 0.36], 0.065);
  helmet(s, [0.7, 0.95, -0.86], [0.1, 0.6, 0], 'us', 'tarp');
  for (const k of [1, -1]) {
    stamp(s, 'white', star(0.17), k > 0 ? [0.9, 0.5, 0.68] : [-0.96, 0.62, -0.86], k > 0 ? [0.85, 0.05, 0.45] : [-1, 0, -0.35], k > 0 ? [0.45, 0, -0.85] : [-0.35, 0, 1], shell);
    stamp(s, 'white', digits('38', 0.24), k > 0 ? [0.9, 0.55, -1.12] : [-0.8, 0.5, 0.74], k > 0 ? [1, 0, -0.35] : [-0.8, 0, 0.5], k > 0 ? [-0.35, 0, -1] : [0.5, 0, 0.8], shell);
  }
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(M26_MANTLET, 0.67, 0.09, 24, 10, -0.02));
    s.lathe('gun', 'cast', [[0.24, 0.28], [0.22, 0.34], [0.17, 0.38], [0.16, 0.48], [0.15, 0.5], [0.1, 0.51]], 28);
    s.lathe('gun', 'cast', [[0.055, 0.26], [0.05, 0.33], [0.024, 0.335], [0.022, 0.31], [0, 0.31]], [-0.48, 0.13, 0], 12).lathe('gun', 'cast', [[0.045, 0.28], [0.04, 0.33], [0.022, 0.335]], [0.37, 0.1, 0], 12).rod('dark', [0.37, 0.1, 0.3], [0.37, 0.1, 0.42], 0.017, 8);
    s.both(() => { s.eye([0.46, 0.38, 0.1], [0, 0, 0], 0.045, 0.015); });
    s.eye([0, 0.4, 0.1], [0, 0, 0], 0.045, 0.015).slab('cast', [0, 0.4, -0.04], [1.2, 0.02, 0.12], [0.3, 0, 0], 0.006);
  });
  s.lathe('barrel', 'paint', [[0.1, 0.46], [0.1, 0.8], [0.094, 1.0], [0.074, muzzle - 0.56], [0.074, muzzle - 0.42]], 24);
  brake(s, muzzle, 0.1, 0.045, 0.44);
}

export function buildM26(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  bow(s);
  sides(s);
  deck(s);
  rear(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[0, 1.2, -3.2, 0.5], [0, 2.0, 5.35, 0.32], [0, 1.52, -2.0, -0.28]],
    running: {
      roadWheels: row(6, Z0, STEP, AXLE, R), wheelGeo: twinWheel(R, 0.15, 0.095, { hub: 0.1, tyre: 0.055, bolts: 8, ribs: 0, cap: 0.05, seg: 26 }),
      sprocket: DRIVE, sprocketGeo: sprocket({ r: 0.286, tip: 0.35, n: 13, x: 0.262, w: 0.035, hub: 0.13, holes: 6, bolts: 10, cap: 0.05, out: 0.28 }),
      idler: IDLER, idlerGeo: twinWheel(IDLER.r, 0.14, 0.1, { hub: 0.1, tyre: 0.05, bolts: 8, ribs: 0, cap: 0.05, seg: 24 }),
      rollers: ROLLERS.map((z) => ({ y: 1.0, z, r: 0.15 })), rollerGeo: twinWheel(0.15, 0.1, 0.1, { hub: 0.06, tyre: 0.03, bolts: 0, cap: 0.02, seg: 14 }),
      arms: [{ spots: row(6, Z0, STEP, AXLE, R, -0.27), geo: swingArm(ARM, 0.08, 0.12, 0.085), from: ARM }],
      linkGeo: usLink(0.584, 0.1524, true), linkPitch: 0.1524, linkOffset: 0.026, sag: 0.05, grip: 0.0762,
    },
  };
}
