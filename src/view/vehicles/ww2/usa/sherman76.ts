import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { M4_MANTLET, M4_TURRET } from '../../../../content/ww2/usa/sherman76.ts';
import type { VehicleModel } from '../../kit.ts';
import { m2 } from '../american.ts';
import { digits, stamp } from '../marks.ts';
import { castSkin, crown, shieldSkin, Shop } from '../shop.ts';
import { shermanGear } from './m4gear.ts';
import { shermanHull } from './m4hull.ts';

const HALF = Math.PI / 2;

function cupola(s: Shop, c: V3) {
  s.at(c, () => {
    s.turn('cast', [[0.44, -0.05], [0.435, 0.02], [0.415, 0.04], [0.345, 0.115], [0.325, 0.14], [0.3, 0.145]], 40);
    for (let i = 0; i < 6; i++) s.at([0, 0, 0], [0, (i / 6) * Math.PI * 2, 0], () => {
      s.slab('cast', [0, 0.072, 0.372], [0.25, 0.07, 0.05], [-0.5, 0, 0], 0.022).slab('lens', [0, 0.074, 0.398], [0.19, 0.032, 0.01], [-0.5, 0, 0]);
    });
    s.turn('paint', [[0.305, 0.14], [0.305, 0.165], [0.285, 0.182], [0.13, 0.192], [0.125, 0.205], [0, 0.21]], 32);
    s.scope([0, 0.2, 0.05], 0, [0.16, 0.06, 0.11]).handle([0.1, 0.19, -0.14], [-0.06, 0.19, -0.14], [0, 1, 0], 0.035);
    s.rod('steel', [-0.13, 0.17, -0.31], [0.13, 0.17, -0.31], 0.032, 10);
    for (const x of [-0.14, 0.14]) s.slab('cast', [x, 0.15, -0.31], [0.03, 0.08, 0.08], 0.015);
  });
}

function loaderHatch(s: Shop) {
  s.at([0.42, 0.855, -0.42], () => {
    s.turn('cast', [[0.345, -0.03], [0.34, 0.02], [0.3, 0.028], [0.29, 0.02]], 32);
    s.both(() => {
      const ring = (r: number, y: number): V3[] => [[0.005, y, r], ...Array.from({ length: 9 }, (_, i): V3 => { const a = ((i + 1) / 10) * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), [0.005, y, -r]];
      s.add('turret', 'paint', castSkin([ring(0.285, 0.02), ring(0.285, 0.044), ring(0.27, 0.054), ring(0.01, 0.056)], 1, 1));
      s.rod('steel', [0.3, 0.045, -0.1], [0.3, 0.045, 0.1], 0.028, 9).slab('cast', [0.25, 0.058, 0], [0.12, 0.02, 0.07], 0.006);
      s.handle([0.09, 0.055, -0.06], [0.09, 0.055, 0.06], [0, 1, 0], 0.03);
    });
  });
}

function turret(s: Shop) {
  const rings = M4_TURRET.map(ringOf), shell = castSkin([...rings, ...crown(rings[3]!, 0.012, [0.93, 0.6, 0.02])], 4, 3);
  s.add('turret', 'cast', shell);
  s.turn('dark', [[0.9, -0.004], [0.9, 0.1]], 40);
  cupola(s, [-0.435, 0.84, -0.49]);
  loaderHatch(s);
  s.scope([0.4, 0.82, 0.12], 0.05, [0.2, 0.08, 0.14], 'cast').scope([-0.42, 0.82, 0.12], 0, [0.22, 0.09, 0.15], 'cast');
  s.at([0, 1.44, -0.88], () => { m2(s, 1.0); });
  s.rod('cast', [0, 0.82, -0.88], [0, 0.9, -0.88], 0.065, 14).rod('cast', [0, 0.84, -0.88], [0, 1.22, -0.88], 0.036, 12);
  s.at([0, 0.55, -1.56], () => {
    s.slab('cast', [0, 0, 0], [0.3, 0.26, 0.2], 0.05).slab('cast', [0, 0.12, 0.02], [0.24, 0.08, 0.16], 0.03);
    s.rod('cast', [0.12, 0.05, -0.05], [0.34, 0.05, -0.12], 0.022, 8).rod('cast', [0.34, -0.02, -0.12], [0.34, 0.12, -0.12], 0.034, 10);
  });
  s.both(() => {
    s.at([0.44, 0.78, -1.38], [0, -0.35, 0], () => { s.slab('cast', [0, 0, -0.07], [0.05, 0.05, 0.22], 0.008).slab('cast', [0, 0.05, -0.17], [0.05, 0.09, 0.03], 0.008); });
    s.eye([0.74, 0.52, -1.1], [0, 1.1, HALF], 0.07, 0.022, 'cast');
    s.eye([0.68, 0.62, 0.62], [0, -0.7, 0], 0.07, 0.021, 'cast');
  });
  s.at([0.93, 0.45, -0.65], [0, 0.32, -0.05], () => {
    s.slab('cast', [0, 0, 0], [0.05, 0.42, 0.34], 0.02).slab('cast', [0.03, -0.01, 0], [0.03, 0.31, 0.24], 0.012);
    for (const z of [-0.08, 0.08]) s.slab('cast', [0.035, 0.17, z], [0.05, 0.07, 0.05], 0.015);
    s.rod('steel', [0.045, 0.18, -0.12], [0.045, 0.18, 0.12], 0.014, 7);
  });
  s.lamp([0.07, 1.02, 0.12], 0.075, [0, 0, 0]).rod('paint', [0.07, 0.81, 0.1], [0.07, 0.96, 0.1], 0.014, 6);
  s.slab('steel', [0, 0.88, 0.2], [0.012, 0.09, 0.03]);
  s.whip([-0.44, 0.83, -1.2], 1.9, 0.08);
  for (const k of [1, -1]) stamp(s, 'white', digits('27', 0.26), [k * 1, 0.42, k > 0 ? 0.12 : -0.02], [k, 0.05, 0.1], [0.1, 0, -k], shell);
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(M4_MANTLET, 0.625, 0.1, 26, 12, 0.02));
    s.lathe('gun', 'cast', [[0.19, 0.395], [0.165, 0.43], [0.142, 0.48], [0.135, 0.69], [0.125, 0.705], [0.088, 0.708]], 30);
    s.lathe('gun', 'cast', [[0.048, 0.4], [0.046, 0.43], [0.028, 0.43]], [0.38, 0.09, 0], 14).lathe('gun', 'dark', [[0.03, 0.428], [0, 0.428]], [0.38, 0.09, 0], 12).rod('steel', [0.38, 0.09, 0.4], [0.38, 0.09, 0.45], 0.012, 7);
    s.lathe('gun', 'cast', [[0.055, 0.4], [0.052, 0.432], [0.034, 0.432]], [-0.36, 0.15, 0], 14).lathe('gun', 'lens', [[0.036, 0.426], [0, 0.426]], [-0.36, 0.15, 0], 12);
    s.both(() => {
      s.slab('cast', [0.585, 0.02, 0.32], [0.035, 0.36, 0.025], [0, 0.6, 0]).eye([0.52, 0.27, 0.28], [0, 0, 0], 0.055, 0.017, 'cast');
      s.bolts([0.592, -0.12, 0.34], [0.592, 0.17, 0.34], 5, [0.5, 0, 0.8], 0.012);
    });
    s.bolts([-0.5, -0.205, 0.38], [0.5, -0.205, 0.38], 7, [0, -0.6, 0.8], 0.013).bolts([-0.5, 0.265, 0.37], [0.5, 0.265, 0.37], 7, [0, 0.7, 0.7], 0.013);
  });
  s.lathe('barrel', 'paint', [[0.088, 0.6], [0.086, 1.1], [0.064, muzzle - 0.42], [0.064, muzzle - 0.38]], 26);
  muzzleBrake(s, muzzle);
}
function muzzleBrake(s: Shop, z1: number) {
  const at = (z: number) => z1 - 0.38 + z, BORE = 0.04;
  s.lathe('barrel', 'paint', [[0.066, at(0)], [0.082, at(0.01)], [0.084, at(0.1)], [0.098, at(0.13)], [0.098, at(0.145)], [BORE, at(0.15)]], 26);
  s.lathe('barrel', 'paint', [[BORE, at(0.195)], [0.1, at(0.2)], [0.116, at(0.225)], [0.116, at(0.245)], [BORE, at(0.25)]], 26);
  s.lathe('barrel', 'paint', [[BORE, at(0.33)], [0.112, at(0.332)], [0.112, at(0.36)], [0.09, z1], [BORE, z1]], 26);
  for (const k of [1, -1]) s.box('barrel', 'paint', [0, k * 0.078, at(0.24)], [0.15, 0.062, 0.24], 0.02);
  s.lathe('barrel', 'dark', [[BORE, z1 - 0.001], [BORE, at(0.33)]], 16).lathe('barrel', 'dark', [[BORE, at(0.15)], [0, at(0.148)]], 16);
}

export function buildSherman(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  shermanHull(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return { groups: s.build(), stains: [[0, 0.95, -2.75, 0.55], [0, 2.34, 4.4, 0.28], [1.1, 1.7, -1.16, -0.3]], running: shermanGear() };
}
