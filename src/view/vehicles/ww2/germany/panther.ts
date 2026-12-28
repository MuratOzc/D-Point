import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { PANTHER_CUPOLA, PANTHER_MANTLET, PANTHER_MG, PANTHER_TURRET, PZ5, pz5Glacis } from '../../../../content/ww2/germany/panther.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { brake, mg34Barrel, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { castSkin, shieldSkin, Shop } from '../shop.ts';
import { pantherGear } from './pz5gear.ts';
import { pantherChassis, pantherStains, rounded, slabOf, upright } from './pz5hull.ts';
export { buildJagdpanther } from './jagdpanther.ts';

const lid = (s: Shop, x0: number, x1: number, z0: number, z1: number, r: number, h: number) => {
  s.add(s.g, 'paint', slabOf(rounded(x0, x1, z0, z1, r), h), upright.clone().multiply(new THREE.Matrix4().makeScale(1, -1, 1)));
};

function frontDeck(s: Shop): void {
  const { deck } = PZ5;
  s.at([0, deck, 0], () => {
    s.both(() => {
      lid(s, 0.35, 0.87, 1.17, 1.58, 0.1, 0.022);
      s.slab('cast', [0.93, 0.03, 1.37], [0.2, 0.05, 0.22], 0.02).turn('cast', [[0.05, 0.02], [0.05, 0.06], [0, 0.065]], 12, [0.97, 0, 1.37]);
      s.handle([0.42, 0.02, 1.3], [0.42, 0.02, 1.45], [0, 1, 0], 0.03);
      s.path('weld', [[0.02, 0, 1.62], [0.9, 0, 1.62], [1.06, 0, 1.5], [1.06, 0, 1.16]], 0.008, 4, 0, 3);
      s.at([1.2, 0, 1.75], () => { s.eye([0, 0.01, 0], [0, 0, 0], 0.045, 0.014); });
    });
    s.at([0.53, 0, 1.79], () => {
      s.turn('cast', [[0.17, 0], [0.165, 0.028], [0.15, 0.034], [0, 0.036]], 22).scope([0, 0.03, 0.02], 0, [0.22, 0.1, 0.16], 'cast');
    });
    s.scope([-0.93, 0, 1.76], -0.7, [0.18, 0.07, 0.12], 'cast');
    s.at([0, 0, pz5Glacis(deck) - 0.13], () => {
      s.extrude('hull', 'cast', [[-0.24, 0], [-0.19, 0.13], [0.19, 0.13], [0.24, 0], [0.13, 0], [0.1, 0.07], [-0.1, 0.07], [-0.13, 0]], 0.12, [0, 0, -0.06], [0, 0, 0], 0.008);
      for (const x of [-0.1, 0.1]) s.slab('paint', [x * 0.8, 0.135, -0.17], [0.05, 0.034, 0.3], [0.12, 0, 0], 0.006);
      s.rod('steel', [-0.2, 0.13, 0], [0.2, 0.13, 0], 0.024, 8);
    });
  });
}

function cupola(s: Shop): void {
  s.at(PANTHER_CUPOLA, () => {
    s.turn('cast', [[0.478, -0.03], [0.476, 0.022], [0.455, 0.03], [0.435, 0.075], [0.405, 0.14], [0.365, 0.195], [0.32, 0.225], [0.262, 0.235], [0.26, 0.2]], 40);
    s.turn('paint', [[0.255, 0.2], [0.255, 0.236], [0.245, 0.248], [0, 0.252]], 28);
    for (let i = 0; i < 7; i++) s.at([0, 0, 0], [0, (i / 7) * Math.PI * 2 + 0.2, 0], () => {
      s.slab('cast', [0, 0.225, 0.325], [0.175, 0.095, 0.13], 0.022).slab('lens', [0, 0.232, 0.391], [0.115, 0.042, 0.008]);
      s.slab('paint', [0, 0.268, 0.4], [0.03, 0.07, 0.022]);
    });
    s.lathe('turret', 'paint', [[0.39, -0.018], [0.428, -0.018], [0.428, 0.018], [0.39, 0.018], [0.39, -0.018]], [0, 0.305, 0], [Math.PI / 2, 0, 0], 32);
    s.slab('paint', [0.27, 0.262, -0.1], [0.2, 0.034, 0.1], 0.01).handle([-0.07, 0.25, 0.05], [0.09, 0.25, 0.05], [0, 1, 0], 0.03);
  });
}

function wallSkin(): THREE.BufferGeometry {
  const [lo, hi] = PANTHER_TURRET.map((q) => ringOf(q).slice(0, q.pts.length)), n = lo!.length, idx: number[] = [];
  for (let i = 0; i + 1 < n; i++) idx.push(i, i + 1, n + i + 1, i, n + i + 1, n + i);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...lo!, ...hi!].flat(), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function turret(s: Shop): void {
  const [lo, hi] = PANTHER_TURRET.map(ringOf) as [V3[], V3[]], n = lo.length, half = n / 2, skin = castSkin([lo, hi], 1, 1);
  s.turn('dark', [[0.8, -0.004], [0.8, 0.05]], 32);
  const top = (z: number) => 0.76 + (0.95 - z) * 0.0432;
  s.both(() => {
    s.add('turret', 'zimm', wallSkin());
    for (let i = 0; i + 1 < half; i++) s.weld(hi[i]!, hi[i + 1]!, 0.01);
    s.weld(lo[half - 1]!, hi[half - 1]!, 0.017).weld(lo[0]!, hi[0]!, 0.012);
    const f = (x: number, y: number): V3 => [x, y, 1.17 - ((y - 0.045) / 0.715) * 0.22 + 0.004];
    s.path('weld', [f(0.93, 0.05), f(0.885, 0.26), f(0.955, 0.27), f(0.87, 0.5), f(0.8, 0.5), f(0.77, 0.6), f(0.7, 0.75)], 0.009, 4, 0, 1);
    s.at([0.6, top(0.86), 0.86], () => { s.eye([0, 0.005, 0], [0, 0, 0], 0.05, 0.017); });
    s.path('weld', [[0.875, 0.56, -0.83], [0.9, 0.5, -0.86], [0.97, 0.3, -0.92]], 0.012, 5, 0.2, 2);
  });
  s.eye([0.0, 0.83, -0.79], [0, Math.PI / 2, 0], 0.055, 0.017);
  s.slab('paint', [0, 0.772, 1.03], [1.5, 0.034, 0.24], [0.04, 0, 0], 0.006);
  cupola(s);
  s.at([-0.35, top(0.5), 0.5], [0.043, 0, 0], () => {
    s.turn('cast', [[0.255, 0], [0.25, 0.02], [0.2, 0.026], [0.195, 0.05], [0.175, 0.062], [0, 0.066]], 28);
    for (let i = 0; i < 7; i++) s.at([0, 0, 0], [0, -0.5 - i * 0.42, 0], () => { s.slab('paint', [0, 0.028, 0.235], [0.09, 0.056, 0.034], 0.006); });
  });
  s.scope([-0.59, top(0.05), 0.05], -0.35, [0.19, 0.09, 0.13], 'cast');
  s.at([-0.6, top(-0.46), -0.46], () => { s.turn('paint', [[0.14, 0], [0.138, 0.022], [0.12, 0.028], [0, 0.03]], 22).turn('dark', [[0.055, 0.031], [0, 0.031]], 10); });
  const lean = Math.atan2(0.36, 0.795);
  s.at([0, 0.5, -1.26 + ((0.5 - 0.045) / 0.795) * 0.36], [-Math.PI / 2 - lean + 2 * lean, 0, 0], () => {
    s.turn('cast', [[0.285, 0.0], [0.28, 0.01], [0.265, 0.01]], 34, [-0.26, 0, 0]).turn('paint', [[0.262, 0], [0.262, 0.022], [0.252, 0.03], [0, 0.032]], 34, [-0.26, 0, 0]);
    s.handle([-0.36, 0.03, 0.11], [-0.16, 0.03, 0.11], [0, 1, 0], 0.035).turn('dark', [[0.014, 0.033], [0, 0.034]], 8, [-0.26, 0, 0]);
    s.slab('cast', [0.065, 0.02, 0], [0.05, 0.04, 0.09], 0.01);
  });
  for (const k of [1, -1]) {
    const c = crossBars(0.24), out: V3 = [k, 0.45, -0.05], along: V3 = [-0.06, 0, -k];
    stamp(s, 'red', digits('421', 0.24), [k * 1.02, 0.4, -0.28], out, along, skin, 0.006);
    stamp(s, 'white', c.white, [k * 0.98, 0.42, 0.52], out, along, skin, 0.006);
    stamp(s, 'black', c.black, [k * 0.98, 0.42, 0.52], out, along, skin, 0.006);
  }
}

function gun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(PANTHER_MANTLET, 0.8, 0.04, 24, 22, -0.14));
    s.lathe('gun', 'cast', [[0.215, 0.28], [0.205, 0.36], [0.17, 0.385], [0.165, 0.5], [0.155, 0.515], [0.1, 0.52]], 28);
    s.lathe('gun', 'dark', [[0.034, 0.338], [0, 0.338]], [0.37, 0.03, 0], 12).lathe('gun', 'cast', [[0.052, 0.3], [0.05, 0.345], [0.034, 0.348]], [0.37, 0.03, 0], 12);
    s.lathe('gun', 'cast', [[0.066, 0.3], [0.062, 0.345], [0.036, 0.352], [0.034, 0.33]], [-0.5, 0.03, 0], 14);
    mg34Barrel(s, [-0.5, 0.03, 0.28], [0, 0, 1], 0.12);
  });
  s.lathe('barrel', 'paint', [[0.105, 0.45], [0.1, 0.6], [0.093, 1.25], [0.088, 1.26], [0.068, muzzle - 0.5], [0.068, muzzle - 0.42]], 26);
  brake(s, muzzle, 0.088, 0.0375, 0.46);
}

export function buildPanther(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates, paste);
  pantherChassis(s, PANTHER_MG, -0.27, { jackets: false });
  frontDeck(s);
  s.whip([1.15, PZ5.deck, -1.93], 1.9, 0.02);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return { groups: s.build(), running: pantherGear(), stains: [...pantherStains, [0, 2.24, 5.2, 0.3]] };
}
