import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { M19_HULL } from '../../../../content/ww2/usa/m19.ts';
import { M24_BOW, m24Half } from '../../../../content/ww2/usa/m24hull.ts';
import type { VehicleModel } from '../../kit.ts';
import { M24_GLACIS, m24Front, m24GlacisY, m24Shield, m24Shoes } from './m24hull.ts';
import { m24Running, m24Suspension, type M24Gear } from './m24gear.ts';
import { bofors, M19_MEN, m19Gun, m19Turret } from './m19mount.ts';
import { digits, stamp } from '../marks.ts';
import { Shop } from '../shop.ts';
import { ropeCoil } from '../stow.ts';

const HALF = Math.PI / 2, H = M19_HULL, A = H.ahead, GEAR: M24Gear = { ahead: A, step: 0.7875, rollers: [1.19, 0.4, -0.41, -1.21] };
const { roof, roofZ } = M24_BOW, FENDER = 1.25;

function front(s: Shop) {
  m24Front(s, A, { corners: true, lift: 0.14, lampX: 0.9 });
  s.at([0, m24GlacisY(2.24, A), 2.24], [M24_GLACIS, 0, 0], () => {
    s.slab('paint', [0, 0.012, 0], [1.14, 0.024, 0.8], 0.01);
    for (const z of [-0.36, 0.36]) s.bolts([-0.53, 0.024, z], [0.53, 0.024, z], 7, [0, 1, 0]);
    s.at([0.08, 0.06, 0.2], [0, HALF, 0], () => { s.tool('shovel', [0, 0, 0]); }).at([0, 0.06, 0.02], [0, -HALF, 0], () => { s.tool('pick', [0, 0, 0]); }).at([0, 0.06, -0.14], [0, HALF, 0], () => { s.tool('axe', [0, 0, 0]); }).at([0, 0.06, -0.27], [0, HALF, 0], () => { s.tool('bar', [0, 0, 0], [0, 0, 0], 0.8); });
  });
  s.cable([[0.62, 1.14, 2.44], [0.64, 1.38, 2.0], [0.4, 1.43, 1.9], [-0.4, 1.43, 1.9], [-0.64, 1.38, 2.0], [-0.62, 1.14, 2.44]], 0.014, false);
  for (const k of [1, -1]) m24Shoes(s, [k * 1.27, FENDER + 0.005, 1.95], 2);
  s.crate([1.25, FENDER, 1.42], [0.36, 0.13, 0.42]);
  ropeCoil(s, [-1.24, FENDER, 1.4], 0.17, [0, 0, 0], 2);
  s.at([0, m24GlacisY(1.79, A), 1.79], [M24_GLACIS, 0, 0], () => { s.slab('cast', [0, 0.012, 0], [0.22, 0.024, 0.26], 0.008); for (const x of [-0.08, 0.08]) s.bolts([x, 0.024, -0.1], [x, 0.024, 0.1], 4, [0, 1, 0], 0.013); });
  s.path('cast', [[0, 1.44, 1.83], [0, 1.56, 1.79], [0, 1.72, 1.67]], 0.055, 10, 0.5, 3).rod('cast', [0, 1.715, 1.674], [0, 1.745, 1.652], 0.082, 16);
  s.whip([0, 1.74, 1.655], 1.5, 0.05);
}

function sides(s: Shop) {
  s.both(() => {
    m24Suspension(s, GEAR);
    m24Shield(s, A, { ribs: [], seams: [1.1, -0.1, -1.2], tail: -0.07 });
    s.weld([m24Half(roof), roof, roofZ + A], [m24Half(roof), roof, H.brow], 0.011).weld([m24Half(roof), roof, H.brow], [m24Half(H.deck), H.deck, H.step], 0.011).weld([m24Half(H.deck), H.deck, H.step], [m24Half(H.deck), H.deck, H.tail], 0.01);
    s.extrude('hull', 'paint', [[-0.83, FENDER], [-0.775, 1.49], [-0.07, 1.49], [-0.07, FENDER]], 0.4, [1.045, 0, 0], [0, HALF, 0], 0.012);
    s.extrude('hull', 'paint', [[1.03, 1.49], [1.04, 1.52], [1.08, 1.535], [1.41, 1.535], [1.45, 1.52], [1.46, 1.49]], 0.7, [0, 0, 0.073], [0, 0, 0], 0.006);
    s.handle([1.24, 1.535, 0.52], [1.24, 1.535, 0.68], [0, 1, 0], 0.035, 0.011).slab('paint', [1.3, 1.45, 0.8], [0.05, 0.15, 0.03], [-0.2, 0, 0], 0.008).rod('steel', [1.26, 1.4, 0.83], [1.34, 1.4, 0.83], 0.012, 6);
    s.lathe('hull', 'cast', [[0.095, 0], [0.09, 0.1], [0.075, 0.15], [0.04, 0.175], [0, 0.18]], [1.14, 1.375, 0.78], [0, -0.25, 0], 16);
    s.leaf('paint', [[0.98, 1.41, -0.05], [1.17, 1.41, -0.05], [1.18, 1.7, -0.42], [1.02, 1.7, -0.42]], 0.034);
    s.path('rust', [[1.3, 1.26, -0.03], [1.32, 1.42, -0.1], [1.4, 1.5, -0.24], [1.5, 1.5, -0.45], [1.5, 1.5, -0.98]], 0.038, 7, 0.4, 3).lathe('hull', 'dark', [[0.033, 0], [0, 0.001]], [1.5, 1.5, -0.982], [0, Math.PI, 0], 10);
    s.lathe('hull', 'paint', [[0.045, 0.44], [0.062, 0.45], [0.062, 0.92], [0.045, 0.93]], [1.5, 1.5, 0], [0, Math.PI, 0], 14).slab('paint', [1.47, 1.375, -0.7], [0.034, 0.25, 0.05]);
    for (let i = 0; i < 6; i++) s.lathe('hull', 'dark', [[0.0635, 0.48 + i * 0.075], [0.0635, 0.515 + i * 0.075]], [1.5, 1.5, 0], [0, Math.PI, 0], 10);
  });
}

function deck(s: Shop) {
  s.at([0, roof, 0], () => {
    s.slab('paint', [0, 0.02, 0.6], [1.36, 0.04, 0.62], 0.012).louvres([0, 0.06, 0.78], 1.2, 0.2, 7, [0, 0, 0], 'paint', 0.5);
    for (const x of [-0.3, 0.3]) s.slab('paint', [x, 0.08, 0.78], [0.025, 0.014, 0.2]);
    s.both(() => { s.turn('cast', [[0.085, 0.03], [0.085, 0.07], [0.06, 0.09], [0, 0.095]], 18, [0.3, 0, 0.47]).rod('steel', [0.23, 0.1, 0.47], [0.37, 0.1, 0.47], 0.01, 5); });
  });
  const c = (H.brow + H.step) / 2, tilt = -Math.atan2(roof - H.deck, H.brow - H.step);
  s.at([0, (roof + H.deck) / 2, c], [tilt, 0, 0], () => {
    s.louvres([0, 0.014, 0], 1.24, 0.35, 11, [0, 0, 0], 'paint', 0.5);
    for (const x of [-0.31, 0, 0.31]) s.slab('paint', [x, 0.036, 0], [0.03, 0.014, 0.35]);
    s.both(() => { s.turn('cast', [[0.085, 0], [0.085, 0.045], [0.06, 0.07], [0, 0.075]], 18, [0.86, 0, 0.02]).rod('steel', [0.79, 0.08, 0.02], [0.93, 0.08, 0.02], 0.01, 5); });
  });
  for (const [z, k] of [[0.62, 1], [0.32, -1]] as const) {
    s.at([0, roof + 0.155, z], [0, k * HALF, 0], () => {
      bofors(s, 'hull', -1.12, 1.1, [0, 0, 0], 10);
      s.lathe('hull', 'canvas', [[0, -1.14], [0.09, -1.13], [0.1, -1], [0.093, -0.7], [0.098, -0.5], [0.07, -0.44]], 11).lathe('hull', 'dark', [[0.101, -0.5], [0.101, -0.47], [0.08, -0.46]], 12);
    });
    for (const x of [-0.48, 0.48]) {
      s.spin('cast', [[0.068, -0.028], [0.1, -0.028], [0.1, 0.028], [0.068, 0.028]], 12, [x, roof + 0.155, z]);
      s.slab('cast', [x, roof + 0.05, z], [0.055, 0.12, 0.12], 0.01).rod('steel', [x - 0.04, roof + 0.155, z + 0.112], [x + 0.04, roof + 0.155, z + 0.112], 0.018, 7).rod('steel', [x, roof + 0.155, z - 0.09], [x, roof + 0.2, z - 0.16], 0.01, 5);
    }
  }
}

function rear(s: Shop) {
  const z = H.tail, top = H.deck;
  s.weld([-m24Half(top), top, z], [m24Half(top), top, z], 0.012);
  s.at([0, 0.95, z], [0, Math.PI, 0], () => {
    s.both((k) => {
      s.slab('paint', [0.38, 0.06, 0.012], [0.72, 0.68, 0.024], 0.008).bolts([0.7, 0.34, 0.024], [0.7, -0.22, 0.024], 5, [0, 0, 1]);
      for (const y of [-0.14, 0.26]) s.rod('paint', [0.745, y - 0.05, 0.03], [0.745, y + 0.05, 0.03], 0.02, 7).slab('paint', [0.65, y, 0.03], [0.18, 0.045, 0.012]);
      if (k > 0) s.rod('steel', [0.05, 0.1, 0.05], [0.26, 0.1, 0.05], 0.014, 7).turn('steel', [[0.03, 0.02], [0.03, 0.06], [0, 0.06]], 9, [0.05, 0.07, 0.03]);
      s.at([0.55, -0.38, 0.0], () => { s.slab('cast', [0, 0, 0.03], [0.1, 0.16, 0.07], 0.02).shackle([0, -0.03, 0.06], [0, 0, 0], 1.05); });
      s.lamp([0.86, 0.36, 0.07], 0.05, [0, 0, 0]).slab(k > 0 ? 'lens' : 'redlamp', [0.86, 0.36, 0.122], [0.05, 0.022, 0.006]);
    });
    s.slab('cast', [0, -0.38, 0.03], [0.3, 0.18, 0.05], 0.02).slab('steel', [0, -0.37, 0.12], [0.13, 0.11, 0.16], 0.025).rod('steel', [0, -0.46, 0.18], [0, -0.28, 0.18], 0.022, 9);
    stamp(s, 'white', digits('19', 0.13), [-0.4, 0.2, 0.027], [0, 0, 1], [1, 0, 0]);
  });
  s.both(() => {
    s.at([1.0, FENDER, z - 0.1], () => {
      s.slab('cast', [0, -0.05, 0.03], [0.17, 0.2, 0.18], 0.02).slab('cast', [0, -0.2, 0.05], [0.12, 0.14, 0.1], 0.02);
      s.turn('cast', [[0.105, 0.03], [0.09, 0.07], [0.06, 0.15], [0.042, 0.25], [0.036, 0.32]], 14);
      s.add('hull', 'cast', new THREE.TorusGeometry(0.06, 0.026, 6, 13).rotateY(HALF).translate(0, 0.37, 0));
      s.leaf('paint', [[0.05, 0, 0.05], [0.38, 0, 0.32], [0.05, 0.14, 0.07]], 0.034);
    });
  });
}

export function buildM19(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  front(s);
  sides(s);
  deck(s);
  rear(s);
  s.into('turret', () => { m19Turret(s); });
  m19Gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    men: M19_MEN,
    stains: [[1.5, 1.5, -1.02, 0.35], [-1.5, 1.5, -1.02, 0.35], [0, 1.95, 1.45, 0.35], [0.8, 1.5, 0.1, -0.25]],
    running: m24Running(GEAR),
  };
}
