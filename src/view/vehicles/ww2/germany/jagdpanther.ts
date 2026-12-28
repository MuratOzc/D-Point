import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { JP, JP_MG, PZ5, jpRoof, pz5Glacis, pz5HalfW } from '../../../../content/ww2/germany/panther.ts';
import type { VehicleModel } from '../../kit.ts';
import { brake, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { castSkin, Shop } from '../shop.ts';
import { pantherGear } from './pz5gear.ts';
import { GLACIS, pantherChassis, pantherStains, rounded, slabOf, upright } from './pz5hull.ts';

const { roofF, roofR, rearBottom, rearTop, gunX, gunY } = JP, FALL = Math.atan2(roofR - roofF, pz5Glacis(roofF) - rearTop);
const flip = new THREE.Matrix4().makeScale(1, -1, 1), LEAN = Math.atan2(rearTop - rearBottom, roofR - PZ5.deck);
const flat = (s: Shop, mat: 'paint' | 'cast' | 'dark', geo: THREE.BufferGeometry, y = 0) => { s.add(s.g, mat, geo, upright.clone().multiply(flip).setPosition(0, y, 0)); };
const onRoof = (s: Shop, x: number, z: number, f: () => void) => { s.at([x, jpRoof(z), z], [FALL, 0, 0], f); };

function collar(s: Shop): void {
  const k = Math.sin(GLACIS), y0 = 1.99;
  const d = (y: number) => (y0 - y) / k;
  s.at([gunX, y0, pz5Glacis(y0)], [GLACIS, 0, 0], () => {
    const hole = rounded(-0.42, 0.42, d(2.44), d(1.77), 0.13, 4).reverse();
    flat(s, 'cast', slabOf(rounded(-0.55, 0.55, d(2.46), d(1.53), 0.15, 4), 0.075, [hole]));
    flat(s, 'dark', slabOf(hole.map(([x, z]): [number, number] => [x * 1.02, z]).reverse(), 0.006));
    for (const x of [-0.36, -0.12, 0.12, 0.36]) {
      s.turn('dark', [[0.052, 0.077], [0, 0.077]], 14, [x, 0, d(1.65)]).bolt([x, 0.07, d(1.65)], [0, 1, 0], 0.028, 0.02);
      if (Math.abs(x) > 0.2) for (const y of [2.05, 2.3]) s.bolt([Math.sign(x) * 0.485, 0.075, d(y)], [0, 1, 0], 0.022, 0.014);
    }
  });
}

function hatch(s: Shop, x: number, z: number, turn: number): void {
  onRoof(s, x, z, () => {
    s.at([0, 0, 0], [0, turn, 0], () => {
      s.turn('paint', [[0.275, 0], [0.275, 0.034], [0.262, 0.042], [0, 0.044]], 30).slab('dark', [0, 0.046, 0], [0.53, 0.006, 0.014]);
      for (const k of [1, -1]) s.slab('cast', [0, 0.05, k * 0.23], [0.1, 0.04, 0.17], 0.012).rod('cast', [-0.08, 0.045, k * 0.31], [0.08, 0.045, k * 0.31], 0.036, 9).stud([0.13, 0.045, k * 0.07], [0, 1, 0], 0.02, 0.015);
    });
  });
}

function roof(s: Shop): void {
  hatch(s, -0.49, 0.28, 0.23);
  hatch(s, 0.49, -0.62, 0.23);
  onRoof(s, -0.6, 0.78, () => {
    s.turn('cast', [[0.285, 0], [0.28, 0.034], [0.235, 0.04], [0.23, 0.055], [0, 0.058]], 32).slab('cast', [0, 0.1, 0.03], [0.24, 0.11, 0.2], 0.02).slab('lens', [0, 0.105, 0.132], [0.17, 0.06, 0.008]);
    s.path('paint', [[-0.13, 0.05, -0.05], [-0.13, 0.24, -0.05], [0.13, 0.24, -0.05], [0.13, 0.05, -0.05]], 0.017, 6, 0.1, 3);
  });
  onRoof(s, 0.44, 0.7, () => {
    const ring = (r: number, a0: number, a1: number): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 8; return [0.12 + Math.cos(a) * r, -0.42 + Math.sin(a) * r]; });
    flat(s, 'paint', slabOf([...ring(0.8, 1.2, 2.15), ...ring(0.5, 2.15, 1.2)], 0.036));
    s.slab('cast', [0.04, 0.09, 0.16], [0.13, 0.17, 0.13], 0.02).slab('lens', [0.04, 0.12, 0.227], [0.08, 0.06, 0.008]);
    s.handle([0.25, 0.034, 0.1], [0.38, 0.034, 0.0], [0, 1, 0], 0.04);
  });
  onRoof(s, 0, -0.2, () => { s.turn('cast', [[0.205, 0], [0.2, 0.05], [0.185, 0.062], [0.13, 0.066], [0.128, 0.115], [0.115, 0.125], [0, 0.127]], 28); for (let i = 0; i < 6; i++) s.stud([Math.cos(i * 1.047) * 0.16, 0.062, Math.sin(i * 1.047) * 0.16], [0, 1, 0], 0.016, 0.014); });
  onRoof(s, 0.6, 0.27, () => { s.turn('paint', [[0.14, 0], [0.138, 0.024], [0.12, 0.03], [0, 0.032]], 22).turn('dark', [[0.055, 0.033], [0, 0.033]], 10); });
  onRoof(s, -0.62, -0.68, () => { s.turn('cast', [[0.19, 0], [0.185, 0.03], [0, 0.034]], 24).scope([0, 0.03, 0], Math.PI, [0.15, 0.085, 0.13], 'cast'); });
  onRoof(s, -0.74, -0.12, () => { s.scope([0, 0, 0], -1.4, [0.2, 0.09, 0.14], 'cast'); });
  onRoof(s, 0.77, -0.1, () => { s.scope([0, 0, 0], 1.4, [0.2, 0.09, 0.12], 'cast'); });
  s.both(() => { onRoof(s, 0.8, 0.86, () => { s.eye([0, 0.005, 0], [0, 0, 0], 0.05, 0.017); }); });
}

function rearWall(s: Shop): void {
  const y = 2.2, z = rearBottom + (y - PZ5.deck) * Math.tan(LEAN);
  s.at([0, y, z], [-Math.PI / 2 + LEAN, 0, 0], () => {
    flat(s, 'paint', slabOf(rounded(-0.305, 0.305, -0.44, 0.36, 0.075), 0.036));
    s.rod('cast', [-0.31, 0.034, 0.39], [0.31, 0.034, 0.39], 0.036, 10);
    for (const x of [-0.2, 0.2]) s.slab('cast', [x, 0.04, 0.32], [0.08, 0.034, 0.16], 0.01);
    s.handle([0, 0.034, -0.32], [0, 0.034, -0.18], [0, 1, 0], 0.05, 0.012);
    s.at([-0.59, 0, 0.0], () => { s.turn('cast', [[0.155, 0], [0.15, 0.028], [0.135, 0.034], [0, 0.038]], 24).slab('cast', [-0.16, 0.025, 0], [0.1, 0.045, 0.09], 0.012); });
    s.slab('paint', [-0.7, 0.07, -0.32], [0.16, 0.14, 0.17], 0.012);
    for (const q of [0.5, 0.78]) s.slab('paint', [0.6, 0.02, -q + 0.62], [0.2, 0.034, 0.04], [0, 0.7, 0], 0.006);
  });
  s.whip([-0.7, 2.56, -1.1], 1.7, 0.03);
}

function casemate(s: Shop): void {
  collar(s);
  roof(s);
  rearWall(s);
  const w = pz5HalfW(roofF), wr = pz5HalfW(roofR);
  s.both(() => {
    s.weld([pz5HalfW(PZ5.deck), PZ5.deck, pz5Glacis(PZ5.deck)], [w, roofF, pz5Glacis(roofF)], 0.014).weld([w, roofF, pz5Glacis(roofF)], [wr, roofR, rearTop], 0.012).weld([wr, roofR, rearTop], [PZ5.top, PZ5.deck, rearBottom], 0.013);
  });
  s.weld([-w, roofF, pz5Glacis(roofF)], [w, roofF, pz5Glacis(roofF)], 0.012).weld([-PZ5.top, PZ5.deck, rearBottom], [PZ5.top, PZ5.deck, rearBottom], 0.013);
  s.at([0.56, 1.95, pz5Glacis(1.95)], () => { s.slab('cast', [0, 0.055, -0.02], [0.27, 0.034, 0.11], 0.01).slab('cast', [0, -0.055, 0.06], [0.27, 0.034, 0.11], 0.01).slab('dark', [0, 0, 0.012], [0.21, 0.08, 0.05], 0); for (const x of [-0.12, 0.12]) s.slab('cast', [x, 0, 0.02], [0.034, 0.12, 0.09], 0.008); });
  const side = [[[1.55, 1.42, 1.9], [1.55, 1.42, -1.05], [0, 1.42, -1.05]], [[w, roofF, 1.1], [w, roofF, -1.05], [0, roofF, -1.05]]] as V3[][];
  for (const k of [1, -1]) {
    const c = crossBars(0.26), n: V3 = [k, 0.577, 0], u: V3 = [0, 0, -k], at = (z: number): V3 => [k * pz5HalfW(2.15), 2.15, z];
    const g = castSkin(k > 0 ? side : side.map((r) => r.map(([x, y, z]): V3 => [-x, y, z]).reverse()), 1, 1);
    stamp(s, 'white', c.white, at(-0.05), n, u, g, 0.006);
    stamp(s, 'black', c.black, at(-0.05), n, u, g, 0.006);
    stamp(s, 'white', digits('314', 0.26), at(-0.55), n, u, g, 0.006);
  }
}

function saukopf(): THREE.BufferGeometry {
  const rows: [z: number, w: number, lo: number, hi: number, round: number][] = [[0.95, 0.165, -0.165, 0.165, 1], [0.9, 0.185, -0.185, 0.185, 1], [0.8, 0.215, -0.215, 0.215, 0.92], [0.66, 0.275, -0.24, 0.265, 0.65], [0.5, 0.34, -0.25, 0.33, 0.42], [0.36, 0.385, -0.25, 0.38, 0.32], [0.26, 0.395, -0.25, 0.4, 0.3], [0.2, 0.36, -0.24, 0.37, 0.3], [0.02, 0.3, -0.2, 0.28, 0.5]];
  const n = 36;
  return castSkin(rows.reverse().map(([z, w, lo, hi, e]) => Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), f = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    return [f(c) * w * (q > 0 ? 1 - 0.12 * (1 - e) * q : 1), (lo + hi) / 2 + (f(q) * (hi - lo)) / 2, z];
  })), 1, 1);
}

export function buildJagdpanther(def: GroundDef): VehicleModel {
  const s = new Shop(), muzzle = def.gun.barrelLength;
  s.plates(def.plates, paste);
  pantherChassis(s, JP_MG, -0.14, { jackets: true });
  casemate(s);
  s.into('gun', () => {
    s.add('gun', 'cast', saukopf());
    s.lathe('gun', 'cast', [[0.165, 0.95], [0.155, 0.965], [0.1, 0.967]], 28);
    s.eye([0, 0.29, 0.62], [0.3, 0, 0], 0.045, 0.014);
  });
  s.lathe('barrel', 'paint', [[0.114, 0.9], [0.114, 1.62], [0.108, 1.63], [0.108, 1.66], [0.12, 1.665], [0.12, 1.76], [0.104, 1.775], [0.1, 1.8], [0.08, muzzle - 0.56], [0.08, muzzle - 0.46]], 28);
  brake(s, muzzle, 0.108, 0.044, 0.5);
  return { groups: s.build(), running: pantherGear(), stains: [...pantherStains, [gunX, gunY, JP.gunZ + muzzle, 0.34]] };
}
