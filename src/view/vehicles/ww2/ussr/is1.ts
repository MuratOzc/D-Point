import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { IS1_CUPOLA, IS1_MANTLET, IS1_TURRET } from '../../../../content/ww2/ussr/is1.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { castSkin, crown, shieldSkin, Shop } from '../shop.ts';
import { isGear } from './isgear.ts';
import { is1Hull } from './is1hull.ts';

const HALF = Math.PI / 2, TOP = 0.835;

function onSkin(skin: THREE.BufferGeometry, y: number, angle: number): V3 {
  const far = new THREE.Vector3(Math.sin(angle) * 4, y, Math.cos(angle) * 4), ray = new THREE.Raycaster(far, new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle)));
  const hit = ray.intersectObject(new THREE.Mesh(skin, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })))[0]?.point ?? far;
  return [hit.x, hit.y, hit.z];
}

function cupola(s: Shop) {
  s.at(IS1_CUPOLA, () => {
    s.turn('cast', [[0.475, -0.03], [0.462, 0.0], [0.455, 0.02], [0.448, 0.13], [0.432, 0.18], [0.395, 0.215], [0.34, 0.238], [0.335, 0.252], [0.315, 0.254], [0.312, 0.242]], 40);
    s.turn('paint', [[0.312, 0.24], [0.3, 0.252], [0, 0.258]], 32).slab('dark', [0, 0.257, 0], [0.012, 0.01, 0.58]);
    for (let i = 0; i < 6; i++) s.at([0, 0, 0], [0, i * 1.047 + 0.4, 0], () => { s.slab('dark', [0, 0.1, 0.447], [0.13, 0.024, 0.014]); });
    s.at([0.02, 0.252, 0.12], () => { s.slab('cast', [0, 0.02, 0], [0.15, 0.04, 0.1], 0.015).slab('lens', [0, 0.024, 0.051], [0.1, 0.02, 0.004]); });
    for (const k of [1, -1]) s.rod('paint', [-0.09, 0.252, k * 0.29], [0.09, 0.252, k * 0.29], 0.022, 7);
  });
}

function roof(s: Shop) {
  s.at([-0.377, TOP, -0.25], () => {
    s.turn('paint', [[0.26, -0.02], [0.26, 0.014], [0.245, 0.026], [0, 0.03]], 30);
    s.slab('cast', [0.02, 0.03, 0.26], [0.16, 0.05, 0.1], 0.02).rod('paint', [-0.12, 0.028, 0.29], [0.42, 0.028, 0.29], 0.02, 8).handle([-0.07, 0.025, -0.08], [0.07, 0.025, -0.08], [0, 1, 0], 0.03);
  });
  s.at([0.44, 0.768, 0.52], [0.09, 0, 0], () => {
    s.turn('cast', [[0.105, 0], [0.1, 0.018], [0.082, 0.024], [0.078, 0.1], [0.062, 0.135], [0.03, 0.15], [0, 0.152]], 20).slab('dark', [0, 0.085, 0.076], [0.07, 0.03, 0.012]);
  });
  s.at([-0.43, 0.76, 0.6], [0.09, 0, 0], () => { s.slab('cast', [0, 0.03, 0], [0.15, 0.07, 0.1], 0.02).slab('dark', [0, 0.036, 0.051], [0.1, 0.025, 0.006]); });
  s.at([-0.12, 0.765, 0.57], [0.09, 0, 0], () => {
    const ring = (r: number, y: number): V3[] => Array.from({ length: 24 }, (_, i): V3 => { const a = (i / 24) * Math.PI * 2, d = r / (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a))) ** 0.8; return [Math.sin(a) * d * 1.15, y, Math.cos(a) * d]; });
    s.add('turret', 'cast', castSkin([ring(0.21, -0.01), ring(0.205, 0.02), ring(0.15, 0.06), ring(0.07, 0.075), ring(0.004, 0.078)], 1, 2));
  });
  s.weld([-0.86, 0.828, 0.07], [0.86, 0.828, 0.07], 0.012);
  s.guard('paint', [[1.04, 0.742], [1.2, 0.756], [1.34, 0.742], [1.45, 0.69]], -0.39, 0.39, 0, 0.034);
  s.both(() => { s.slab('paint', [0.385, 0.705, 1.31], [0.034, 0.1, 0.26], [0.2, 0, 0], 0.006); });
  s.whip([0.66, 0.805, -0.04], 1.5, 0.1).turn('cast', [[0.07, -0.02], [0.065, 0.02], [0.04, 0.03]], 16, [0.66, 0.81, -0.04]);
}

function turret(s: Shop) {
  const rings = IS1_TURRET.map(ringOf), skin = castSkin([...rings, ...crown(rings.at(-1)!, 0.01, [0.94, 0.55, 0.02])], 3, 3);
  s.add('turret', 'cast', skin);
  s.turn('steel', [[0.96, -0.004], [0.96, 0.08]], 40);
  cupola(s);
  roof(s);
  const rim = rings[5]!, n = rim.length;
  for (let i = 0; i < n - 1; i++) s.weld([rim[i]![0] * 0.97, rim[i]![1] + 0.004, rim[i]![2] * 0.97], [rim[i + 1]![0] * 0.97, rim[i + 1]![1] + 0.004, rim[i + 1]![2] * 0.97], 0.01);
  for (const k of [1, -1]) {
    s.path('cast', [[0.68, 0.61], [0.58, 0.625], [0.48, 0.62], [0.36, 0.595], [0.24, 0.545], [0.15, 0.48]].map(([y, a]) => onSkin(skin, y!, k * a!)), 0.012, 5, 0.4, 3);
    for (const [y, a] of [[0.56, 0.66], [0.59, 0.84]] as const) {
      const [x, , z] = onSkin(skin, y, k * a);
      s.at([x, y, z], [0, k * a, 0], () => { s.path('cast', [[0, 0.05, -0.03], [0, 0.045, 0.035], [0, -0.01, 0.055], [0, -0.05, 0.02]], 0.018, 6, 0.4, 3); });
    }
    const plug = onSkin(skin, 0.42, k * 1.12);
    s.at(plug, [0, k * 1.2, 0], () => { s.lathe('turret', 'cast', [[0.05, -0.03], [0.046, 0.014], [0.03, 0.022], [0, 0.024]], 14); });
    s.path('paint', [0.95, 1.4, 1.75, 2.1, 2.35].map((a) => { const p = onSkin(skin, 0.75, k * a); return [p[0] * 1.03, 0.77, p[2] * 1.03] as V3; }), 0.013, 6, 0.3, 4);
    stamp(s, 'white', digits('126', 0.3), [k * 1.02, 0.42, -0.42], [k, 0.3, 0], [0, 0, -k], skin);
  }
  s.at([0.49, 0.43, -1.36], [0, Math.PI - 0.32, 0], () => {
    s.lathe('turret', 'cast', [[0.25, -0.12], [0.24, 0.02], [0.225, 0.034], [0.17, 0.04]], 28).lathe('turret', 'cast', [[0.17, 0.03], [0.15, 0.09], [0.1, 0.145], [0.05, 0.17], [0, 0.175]], 22);
    for (let i = 0; i < 8; i++) s.bolt([Math.cos(i * 0.785) * 0.2, Math.sin(i * 0.785) * 0.2, 0.034], [0, 0, 1], 0.018);
    s.rod('dark', [0, 0, 0.15], [0, 0, 0.38], 0.016, 8);
  });
}

function piece(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(IS1_MANTLET, 0.303, 0.012, 14, 16, 0));
    for (const x of [-0.306, 0.306]) s.path('dark', Array.from({ length: 9 }, (_, i): V3 => { const a = -0.8 + i * 0.22; return [x, Math.sin(a) * 0.437, Math.cos(a) * 0.437]; }), 0.011, 5, 0.4, 2);
    s.lathe('gun', 'cast', [[0.235, 0.36], [0.225, 0.43], [0.15, 0.452], [0.142, 0.5], [0.13, 0.505], [0.125, 0.64], [0.135, 0.645], [0.135, 0.68], [0.12, 0.685], [0.12, 0.72], [0.08, 0.725]], 28);
    for (let i = 0; i < 4; i++) { const a = i * HALF + 0.785; s.rod('cast', [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.42], [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.485], 0.034, 6); }
    for (const [x, y] of [[-0.24, 0.085], [0.25, 0.045]] as const) s.lathe('gun', 'dark', [[0.024, 0.41], [0.024, 0.441], [0, 0.441]], [x, y, 0], 12);
    s.rod('dark', [-0.24, 0.085, 0.42], [-0.24, 0.085, 0.49], 0.013, 7);
  });
  s.lathe('barrel', 'paint', [[0.088, 0.7], [0.086, 1.2], [0.064, muzzle - 0.16], [0.064, muzzle - 0.13], [0.072, muzzle - 0.12], [0.072, muzzle - 0.01], [0.068, muzzle], [0.0425, muzzle]], 26);
  s.lathe('barrel', 'dark', [[0.0425, muzzle], [0.0425, muzzle - 0.35], [0, muzzle - 0.35]], 16);
}

export function buildIS1(def: GroundDef): VehicleModel {
  const s = new Shop(), t = def.turret.pivot, g = def.gun.pivot;
  s.plates(def.plates);
  is1Hull(s);
  s.into('turret', () => { turret(s); });
  piece(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[1.0, 1.76, -2.45, 0.5], [-1.0, 1.76, -2.45, 0.5], [0, t[1] + g[1], t[2] + g[2] + def.gun.barrelLength, 0.3], [0.4, t[1], -2.5, -0.35]],
    running: isGear(),
  };
}
