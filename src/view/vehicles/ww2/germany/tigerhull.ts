import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { PZ6 } from '../../../../content/ww2/germany/tiger1.ts';
import { mg34Barrel } from '../german.ts';
import type { Shop } from '../shop.ts';
import { clip } from '../stow.ts';

const HALF = Math.PI / 2, { roof: ROOF, w: W, tub, plateF, plateT, sideF, sideR, footR, tail, noseY, noseZ } = PZ6;
const LEAN = Math.atan2(plateF - plateT, ROOF - sideF), DROP = Math.atan2(sideF - noseY, noseZ - plateF), REAR = Math.atan2(footR - tail, ROOF - sideR);
const plateZ = (y: number) => plateF - ((y - sideF) / (ROOF - sideF)) * (plateF - plateT), rearZ = (y: number) => footR - (y - sideR) * Math.tan(REAR);

function front(s: Shop) {
  s.at([0.53, 1.565, plateZ(1.565)], [-LEAN, 0, 0], () => {
    for (const x of [-0.255, 0.255]) s.slab('cast', [x, 0, 0.05], [0.13, 0.27, 0.12], 0.025);
    s.slab('cast', [0, 0.062, 0.065], [0.4, 0.105, 0.13], 0.02).slab('cast', [0, -0.07, 0.055], [0.4, 0.07, 0.11], 0.012).slab('dark', [0, -0.012, 0.04], [0.38, 0.05, 0.1], 0);
    s.extrude('hull', 'cast', [[0, -0.115], [0.2, -0.15], [0.2, -0.17], [0, -0.17]], 0.5, [-0.25, 0, 0], [0, -HALF, 0], 0.008);
  });
  s.at([-0.55, 1.59, plateZ(1.59)], [HALF - LEAN, 0, 0], () => {
    s.turn('cast', [[0.178, 0], [0.175, 0.03], [0.16, 0.055], [0.15, 0.1], [0.125, 0.135], [0.09, 0.15], [0.088, 0.1]], 30).turn('dark', [[0.09, 0.1], [0, 0.1]], 20);
    for (const k of [1, -1]) s.slab('cast', [0, 0.125, k * 0.065], [0.15, 0.05, 0.05], 0.012);
    s.turn('cast', [[0.05, 0.08], [0.046, 0.14], [0.025, 0.155]], 14);
  });
  mg34Barrel(s, [-0.55, 1.62, plateZ(1.59) + 0.12], [0, 0.03, 1], 0.32);
  s.weld([-W, sideF, plateF + 0.003], [W, sideF, plateF + 0.003], 0.011).weld([-W, ROOF, plateT], [W, ROOF, plateT], 0.01).weld([-0.9, noseY, noseZ + 0.003], [0.9, noseY, noseZ + 0.003], 0.011);
  s.at([0, 1.6, plateZ(1.6)], () => {
    s.slab('paint', [0, 0, 0.05], [0.13, 0.034, 0.14], 0.006).rod('paint', [0, 0, 0.09], [0, 0.07, 0.1], 0.024, 9).lamp([0, 0.15, 0.12], 0.082);
    s.path('dark', [[0, 0.12, 0.03], [-0.06, 0.06, 0.02], [-0.08, 0.19, -0.05]], 0.009, 5);
  });
  s.at([0, (sideF + noseY) / 2, (plateF + noseZ) / 2], [DROP, 0, 0], () => {
    s.both(() => {
      const long = Math.hypot(noseZ - plateF, sideF - noseY) + 0.02;
      s.slab('paint', [1.265, 0, 0], [0.62, 0.034, long], 0.004).slab('paint', [1.685, -0.002, 0], [0.19, 0.034, long], 0.004);
      for (const z of [-0.24, 0.16]) s.slab('steel', [1.58, 0.02, z], [0.12, 0.014, 0.05], 0).rod('steel', [1.58, 0.022, z - 0.04], [1.58, 0.022, z + 0.04], 0.013, 7);
      for (const x of [1.12, 1.4]) s.rod('paint', [x, 0.02, -0.34], [x + 0.09, 0.02, -0.34], 0.02, 7);
    });
    s.tool('shovel', [-0.15, 0.025, -0.19], [0, HALF, 0], 1.15).handle([0.42, 0, 0.2], [0.6, 0, 0.2], [0, 1, 0], 0.05, 0.011);
    for (const x of [-0.45, 0.2]) clip(s, [x, 0, -0.19], [0, HALF, 0], 0.05);
  });
  s.both(() => {
    s.extrude('hull', 'paint', [[-2.3, 1.36], [-2.93, 1.262], [-3.04, 1.23], [-3.04, 0.85], [-2.93, 0.62], [-2.6, 0.44], [-2.3, 0.42]], 0.066, [tub - 0.058, 0, 0], [0, HALF, 0], 0.006);
    uBolt(s, 0.935, 0.93, 2.985, 0.03);
    s.spin('cast', [[0.34, 0], [0.33, 0.03], [0.24, 0.05], [0, 0.05]], 24, [tub, 0.73, 2.47]);
  });
}
function uBolt(s: Shop, x: number, y: number, z: number, out: number) {
  s.lathe('hull', 'steel', [[0, -0.1], [0.045, -0.1], [0.045, 0.1], [0.03, 0.112], [0, 0.112]], [x, y, z], [0, HALF, 0], 10);
  s.path('steel', [[x + 0.065, y, z], [x + 0.068, y - 0.13, z + out], [x, y - 0.21, z + out], [x - 0.068, y - 0.13, z + out], [x - 0.065, y, z]], 0.023, 7, 0.3, 3);
}

function sides(s: Shop) {
  const from = 2.19, to = footR + 0.03, fall = Math.atan2(1.52 - 1.29, from - to), long = (from - to) / 4, line = (z: number) => 1.52 - (from - z) * Math.tan(fall);
  s.both((k) => {
    s.slab('paint', [W + 0.012, line((from + to) / 2) + 0.02, (from + to) / 2], [0.034, 0.05, from - to], [-fall, 0, 0], 0);
    for (let i = 0; i < 4; i++) {
      const z = from - long * (i + 0.5), bend = [0.03, -0.015, 0.03, -0.01][i]! * k;
      s.at([W + 0.015, line(z), z], [-fall, 0, -0.62 + bend], () => {
        s.slab('paint', [0.18, 0, 0], [0.36, 0.034, long - 0.014], 0.005);
        s.bolts([0.03, 0.017, long * 0.42], [0.03, 0.017, -long * 0.42], 4, [0, 1, 0], 0.015, 0.014);
      });
    }
    s.weld([W, ROOF, plateT], [W, ROOF, tail], 0.01).weld([W, sideF, plateF], [W, ROOF, plateT], 0.012).weld([W, sideR, footR], [W, ROOF, tail], 0.012);
    for (const z of [1.7, 0.4, -1.0, -2.3]) s.slab('paint', [W + 0.02, 1.7, z], [0.05, 0.04, 0.05], 0.006);
  });
}

function deck(s: Shop) {
  s.both(() => {
    s.at([0.88, ROOF, 1.57], () => {
      s.turn('cast', [[0.305, 0], [0.3, 0.02], [0.285, 0.024]], 30).turn('paint', [[0.28, 0.015], [0.28, 0.038], [0.265, 0.05], [0, 0.056]], 30);
      s.scope([-0.04, 0.05, 0.07], 0.6, [0.19, 0.075, 0.12], 'cast').handle([-0.1, 0.055, -0.13], [0.08, 0.055, -0.13], [0, 1, 0], 0.035, 0.011);
      s.slab('cast', [0.27, 0.03, -0.12], [0.2, 0.04, 0.08], [0, 0.4, 0], 0.012).rod('cast', [0.34, 0.035, -0.23], [0.4, 0.035, -0.09], 0.028, 9);
    });
    s.at([1.035, ROOF + 0.006, 0], () => {
      s.louvres([0, 0.004, -1.52], 0.9, 0.7, 13, [0, 0, 0], 'cast', 0.45);
      for (const x of [-0.225, 0, 0.225]) s.block('cast', [x, 0.024, -1.52], [0.034, 0.012, 0.7], 'XxY');
      s.turn('cast', [[0.095, 0], [0.095, 0.034], [0.08, 0.042], [0, 0.044]], 18, [0.01, 0, -1.3]);
      s.slab('paint', [0.02, 0.004, -2.1], [0.94, 0.02, 0.4], 0.006).slab('paint', [0.03, 0.018, -2.1], [0.32, 0.02, 0.2], 0.006).turn('cast', [[0.09, 0.02], [0.088, 0.045], [0, 0.05]], 18, [0.03, 0, -2.1]);
      s.louvres([0.02, 0.004, -2.6], 0.9, 0.4, 5, [0, 0, 0], 'cast', 0);
      for (let i = 1; i < 10; i++) s.block('cast', [0.02 - 0.45 + i * 0.09, 0.02, -2.6], [0.022, 0.014, 0.4], 'XxY');
    });
    const run: V3[] = [[1.33, ROOF + 0.026, 1.85], [1.42, ROOF + 0.024, 1.3], [1.44, ROOF + 0.024, 0.3], [1.42, ROOF + 0.024, -0.7]];
    s.cable(run, 0.016);
    for (const z of [1.55, 0.7, -0.3]) clip(s, [1.435, ROOF, z], [0, 0, 0], 0.045);
  });
  s.turn('cast', [[0.17, 0], [0.165, 0.03], [0.12, 0.055], [0, 0.065]], 22, [0, ROOF, 1.84]);
  s.turn('cast', [[0.265, 0], [0.262, 0.03], [0.23, 0.05], [0.12, 0.062], [0, 0.066]], 30, [0, ROOF, -2.04]).slab('cast', [0.0, ROOF + 0.02, -1.76], [0.16, 0.04, 0.1], 0.012);
  s.turn('cast', [[0.175, 0], [0.172, 0.022], [0.14, 0.03], [0.13, 0.065], [0, 0.072]], 24, [0.17, ROOF, -2.68]).turn('cast', [[0.095, 0], [0.093, 0.03], [0, 0.036]], 18, [-0.22, ROOF, -2.74]);
  s.bolts([-0.52, ROOF, -1.3], [-0.52, ROOF, -2.8], 7, [0, 1, 0]).bolts([0.52, ROOF, -1.3], [0.52, ROOF, -2.8], 7, [0, 1, 0]);
  s.rod('wood', [-1.24, ROOF + 0.036, 1.15], [-1.24, ROOF + 0.036, -0.7], 0.022, 7).rod('steel', [-1.24, ROOF + 0.036, -0.7], [-1.24, ROOF + 0.036, -0.78], 0.026, 7);
  s.tool('bar', [1.26, ROOF + 0.03, 0.6], [0, 0.02, 0]);
  s.whip([-1.45, ROOF, -1.04], 2, 0.05);
}

function exhaust(s: Shop) {
  s.at([0.375, 0.84, rearZ(0.84)], [-REAR, 0, 0], () => {
    const pts = [[0.176, 0], [0.21, 0], [0.21, 1.12], [0.176, 1.12], [0.176, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    s.at([0, 0, -0.13], () => { s.add('hull', 'paint', new THREE.LatheGeometry(pts, 16, HALF, Math.PI)); });
    for (const x of [-0.193, 0.193]) s.slab('paint', [x, 0.56, -0.065], [0.034, 1.12, 0.13], 0);
    s.turn('cast', [[0, 0.12], [0.12, 0.13], [0.15, 0.2], [0.15, 0.55], [0.1, 0.6]], 18, [0, 0, -0.16]).turn('rust', [[0.085, 0.55], [0.085, 1.07], [0.075, 1.09]], 18, [0, 0, -0.16]).turn('dark', [[0.078, 1.08], [0, 1.08]], 14, [0, 0, -0.16]);
    for (const y of [0.3, 0.8]) for (const x of [-0.24, 0.24]) s.slab('paint', [x, y, -0.015], [0.08, 0.1, 0.034], 0.006).stud([x, y, -0.032], [0, 0, -1], 0.018, 0.018);
  });
}
function rear(s: Shop) {
  const at = (x: number, y: number, f: () => void) => { s.at([x, y, rearZ(y)], [-HALF - REAR, 0, 0], f); };
  s.both(() => {
    exhaust(s);
    at(0.77, 0.83, () => { s.turn('cast', [[0.11, 0], [0.105, 0.03], [0.085, 0.034], [0.08, 0.05], [0, 0.054]], 20).stud([0, 0.0, 0.13], [0, 1, 0], 0.03, 0.03).stud([0, 0, -0.13], [0, 1, 0], 0.03, 0.03); });
    const a = -0.985;
    s.at([0, 1.01, -3.0], [a, 0, 0], () => {
      s.slab('paint', [1.29, 0, 0], [0.55, 0.034, 0.5], 0.005).slab('paint', [1.675, 0, 0], [0.19, 0.034, 0.5], 0.005);
      for (const x of [1.05, 1.52]) s.slab('paint', [x, 0.03, 0], [0.034, 0.06, 0.5], 0);
      s.rod('paint', [1.02, 0.0, 0.26], [1.56, 0, 0.26], 0.026, 9);
    });
    s.extrude('hull', 'paint', [[2.6, 1.1], [2.93, 1.1], [2.99, 1.06], [2.99, 0.82], [2.86, 0.6], [2.72, 0.46], [2.6, 0.46]], 0.066, [tub - 0.058, 0, 0], [0, HALF, 0], 0.006);
    uBolt(s, 0.935, 0.97, -2.93, -0.03);
    s.weld([0.96, sideR, footR - 0.002], [W, sideR, footR - 0.002], 0.01);
  });
  at(0, 1.57, () => {
    s.add('hull', 'cast', new THREE.ExtrudeGeometry(new THREE.Shape([[0, -0.21], [0.11, -0.04], [0.11, 0.04], [0, 0.21], [-0.11, 0.04], [-0.11, -0.04]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.034, bevelEnabled: false }).rotateX(-HALF));
    for (const z of [-0.15, 0, 0.15]) s.bolt([0, 0.034, z], [0, 1, 0], 0.024, 0.02);
  });
  at(0, 0.83, () => { s.turn('cast', [[0.12, 0], [0.115, 0.022], [0, 0.026]], 22).bolt([0, 0.024, 0], [0, 1, 0], 0.025, 0.02); });
  s.slab('cast', [0, 0.6, rearZ(0.6) - 0.05], [0.1, 0.12, 0.13], 0.02).rod('steel', [0, 0.52, rearZ(0.6) - 0.1], [0, 0.69, rearZ(0.6) - 0.1], 0.022, 9);
  s.at([1.33, 1.3, rearZ(1.4) - 0.13], [0, Math.PI, 0], () => { s.crate([0, 0, 0], [0.43, 0.21, 0.24], [0, 0, 0], 'paint'); });
  s.at([-1.1, 1.36, rearZ(1.36) - 0.085], () => {
    s.rod('paint', [-0.2, 0, 0], [0.14, 0, 0], 0.07, 12).rod('steel', [0.14, 0, 0], [0.27, 0, 0], 0.042, 10).slab('steel', [-0.215, 0, 0], [0.04, 0.17, 0.17], 0.008).slab('steel', [0.28, 0, 0], [0.034, 0.1, 0.1], 0.008);
    for (const x of [-0.13, 0.09]) s.slab('steel', [x, 0, 0.005], [0.04, 0.17, 0.16], 0.01);
  });
  s.lathe('hull', 'base', [[0, -0.05], [0.05, -0.045], [0.055, 0], [0.05, 0.01]], [1.45, 1.62, rearZ(1.62) - 0.05], [0, Math.PI, 0], 10).lathe('hull', 'redlamp', [[0.05, 0.008], [0, 0.02]], [1.45, 1.62, rearZ(1.62) - 0.05], [0, Math.PI, 0], 10);
}

export function tigerHull(s: Shop): void { front(s); sides(s); deck(s); rear(s); }
