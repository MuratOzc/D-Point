import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { FLAK_BARRELS, WIRBEL_TURRET } from '../../../../content/ww2/germany/wirbelwind.ts';
import type { Seat } from '../../../men/man.ts';
import type { VehicleModel } from '../../kit.ts';
import { linkRack, notek, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { PZ4_LINK, pz4BowGun, pz4GlacisHatches, pz4Running, pz4Suspension, pz4Visor } from './pz4.ts';
import { spareLink, sprocket, twinWheel } from '../running.ts';
import { castSkin, openTop, Shop } from '../shop.ts';
import { bucket, rolled, tarp } from '../stow.ts';

const FENDER = 1.15;

function hull(s: Shop) {
  const front = (y: number) => 1.74 - (y - 1.17) * 0.1765;
  pz4Visor(s, [0.63, 1.46, front(1.46)]);
  pz4BowGun(s, [-0.64, 1.44, front(1.44)]);
  s.weld([-1.3, 1.68, 1.655], [1.3, 1.68, 1.655], 0.012).weld([-0.9, 0.92, 2.504], [0.9, 0.92, 2.504], 0.013);
  s.at([0, 1.045, 2.12], [0.3178, 0, 0], () => {
    pz4GlacisHatches(s);
  });
  linkRack(s, [0, 0.76, 2.46], [Math.PI / 2 + 0.24, 0, 0], 2, 0.125, () => { for (const x of [-0.52, 0, 0.52]) s.at([x, 0, 0], () => { spareLink(s, { ...PZ4_LINK, w: 0.48, spare: true }); }); });
  s.both((k) => {
    s.slab('cast', [0.8, 0.6, 2.42], [0.09, 0.2, 0.12], 0.02).shackle([0.8, 0.58, 2.48], [0, 0, 0], 0.95);
    s.slab('paint', [1.17, FENDER, -0.42], [0.56, 0.012, 4.75]).slab('paint', [1.445, FENDER - 0.03, -0.42], [0.012, 0.07, 4.75]);
    s.guard('paint', [[1.95, FENDER + 0.006], [2.3, FENDER - 0.02], [2.5, FENDER - 0.09], [2.63, FENDER - 0.22], [2.66, FENDER - 0.32]], 0.89, 1.45, 0.05).rod('paint', [0.9, FENDER - 0.006, 2.32], [1.44, FENDER - 0.006, 2.32], 0.012, 6);
    s.guard('paint', [[-2.78, FENDER + 0.006], [-2.92, FENDER - 0.03], [-3.02, FENDER - 0.12], [-3.05, FENDER - 0.22]], 0.89, 1.45, 0.05);
    for (let i = 0; i < 7; i++) s.slab('paint', [1.17, FENDER + 0.009, 1.75 - i * 0.68], [0.54, 0.01, 0.025]);
    pz4Suspension(s, 2.28);
    s.weld([1.3, 1.17, 1.745], [1.3, 1.68, 1.655], 0.012).weld([1.302, 1.68, 1.65], [1.302, 1.68, -2], 0.01).weld([1.302, 1.68, -2], [1.302, 1.5, -2.68], 0.01);
    s.at([0.65, 1.68, 1.385], () => {
      s.slab('paint', [0, 0.012, 0], [0.52, 0.026, 0.4], 0.012).turn('paint', [[0.07, 0.02], [0.07, 0.045], [0, 0.052]], 14, [0.05, 0, 0.04]).handle([-0.2, 0.024, -0.05], [-0.2, 0.024, 0.09], [0, 1, 0], 0.03);
      for (const x of [-0.16, 0.16]) s.rod('paint', [x - 0.05, 0.026, -0.21], [x + 0.05, 0.026, -0.21], 0.022, 7);
    });
    s.at([1.3, 1.46, 1.3], [0, Math.PI / 2, 0], () => { s.slab('cast', [0, 0, 0.02], [0.24, 0.13, 0.05], 0.015).slab('lens', [0, 0.0, 0.047], [0.14, 0.012, 0.004]); });
    s.at([1.3, 1.44, -1.46], [0, 0, -Math.PI / 2], () => { s.louvres([0, 0.02, 0], 0.3, 0.86, 7, [0, 0, 0], 'paint', k * 0.5); });
    s.louvres([1.05, 1.7, -1.46], 0.34, 0.8, 8, [0, 0, 0], 'paint', 0.5);
  });
  s.at([0, 1.68, -1.46], () => {
    s.both(() => {
      s.slab('paint', [0.42, 0.014, 0], [0.74, 0.03, 0.92], 0.012).handle([0.14, 0.03, -0.1], [0.14, 0.03, 0.1], [0, 1, 0], 0.035);
      for (const z of [-0.3, 0.3]) s.rod('paint', [0.79, 0.024, z - 0.06], [0.79, 0.024, z + 0.06], 0.022, 7);
      s.louvres([0.46, 0.04, 0.05], 0.42, 0.42, 5, [0, 0, 0], 'paint', 0.45);
    });
  });
  notek(s, [1.17, FENDER + 0.24, 2.28]);
  s.lamp([-1.17, FENDER + 0.12, 2.25], 0.075, [0, 0, 0], 'paint', true);
  s.tool('bar', [1.38, FENDER + 0.03, 0.4]).tool('shovel', [1.37, FENDER + 0.03, -1.4]);
  s.at([1.3, 1.42, 0.2], [0, 0, -Math.PI / 2], () => {
    s.slab('paint', [0.0, 0.05, 0.0], [0.26, 0.1, 0.9], 0.012).slab('paint', [-0.13, 0.055, 0], [0.02, 0.12, 0.94], 0.006);
    for (const z of [-0.25, 0.25]) s.slab('dark', [-0.06, 0.104, z], [0.1, 0.012, 0.03]);
  });
  linkRack(s, [-1.3, 1.42, 0.1], [0, 0, Math.PI / 2], 7, 0.13, () => { spareLink(s, { ...PZ4_LINK, w: 0.36, spare: true }); });
  s.cable([[-1.32, 1.22, 1.1], [-1.34, 1.2, 0.3], [-1.34, 1.22, -0.8], [-1.32, 1.2, -1.9]], 0.014);
  s.at([0, 0.98, -2.86], () => {
    s.spin('rust', [[0, -0.62], [0.15, -0.61], [0.17, -0.58], [0.17, 0.58], [0.15, 0.61], [0, 0.62]], 24, [-0.12, 0, 0]);
    for (const x of [-0.55, -0.12, 0.31]) s.spin('paint', [[0.172, x - 0.02], [0.178, x], [0.172, x + 0.02]], 24).slab('paint', [x, 0.06, 0.12], [0.05, 0.26, 0.14]);
    s.path('rust', [[0.44, 0.04, 0], [0.56, 0.04, 0], [0.62, 0.08, -0.02], [0.62, 0.22, -0.06]], 0.05, 12, 0.4).lathe('hull', 'dark', [[0.043, 0], [0, 0.001]], [0.62, 0.222, -0.06], [-Math.PI / 2, 0, 0], 12);
  });
  s.both(() => { s.shackle([0.7, 0.62, -2.64], [0, Math.PI, 0], 0.95).slab('cast', [0.7, 0.62, -2.62], [0.09, 0.18, 0.08], 0.02); });
  s.lamp([-1.05, 1.34, -2.78], 0.045, [0, Math.PI, 0], 'dark', true);
  s.at([0.5, 1.36, -2.76], [0, Math.PI / 2, 0], () => { s.tool('jack', [0, 0, 0]); });
  s.at([0, 1.59, -2.34], [-0.2588, 0, 0], () => {
    s.jerry([1.02, 0, 0.02], [0, Math.PI / 2, 0]).jerry([1.02, 0, -0.17], [0, Math.PI / 2, 0]);
    s.slab('paint', [0, 0.012, 0], [1.1, 0.026, 0.5], 0.01).bolts([-0.5, 0.025, 0.2], [0.5, 0.025, 0.2], 7, [0, 1, 0]).bolts([-0.5, 0.025, -0.2], [0.5, 0.025, -0.2], 7, [0, 1, 0]).handle([-0.12, 0.025, 0], [0.12, 0.025, 0], [0, 1, 0], 0.035);
    s.turn('paint', [[0.085, 0], [0.085, 0.03], [0, 0.036]], 16, [-0.8, 0, 0.1]);
    for (const z of [-0.02, 0.1]) s.at([-1.02, z + 0.06, -0.08], () => { s.turn('rubber', [[0.19, 0], [0.235, 0.012], [0.235, 0.078], [0.19, 0.09]], 24).turn('base', [[0.19, 0.075], [0.08, 0.04], [0.075, 0.08], [0, 0.085]], 20); });
  });
}

function turret(s: Shop) {
  const rings = WIRBEL_TURRET.map(ringOf) as [V3[], V3[], V3[]], [lo, mid, hi] = rings, n = lo.length, skin = castSkin(rings, 1, 1);
  openTop(s, rings, 0.03, 0.82, 1.0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s.weld(lo[i], mid[i], 0.011).weld(mid[i], hi[i], 0.011).rod('paint', hi[i], hi[j], 0.016, 7);
    if (i !== n - 1) s.weld(mid[i], mid[j], 0.012);
  }
  s.turn('steel', [[0.88, -0.004], [0.88, 0.065]], 36);
  s.both((k) => {
    s.eye([0.62, 1.02, 0.78], [0, 0.6, 0], 0.045, 0.015).eye([0.7, 1.02, -0.72], [0, -0.7, 0], 0.045, 0.015);
    for (let i = 0; i < 4; i++) s.at([0.68 + i * 0.07, 0.1, 0.42], [0, 0.1, 0], () => { magazine(s); });
    s.slab('base', [0.78, 0.16, 0.42], [0.34, 0.04, 0.26]).slab('base', [0.78, 0.22, 0.29], [0.34, 0.16, 0.016]).slab('base', [0.78, 0.22, 0.55], [0.34, 0.16, 0.016]);
    s.slab('base', [0.47, -0.2, 0.1], [0.05, 0.9, 0.5], 0.02).slab('base', [0.47, 0.4, 0.12], [0.07, 0.42, 0.24], 0.03).spin('steel', [[0.09, 0], [0.09, 0.03], [0.05, 0.05], [0, 0.05]], 16, [0.5, 0.6, 0.12]);
    s.turn('canvas', [[0, 0], [0.17, 0], [0.18, 0.04], [0.16, 0.07], [0, 0.08]], 16, [0.62, -0.3, -0.42]).rod('dark', [0.62, -0.95, -0.42], [0.62, -0.3, -0.42], 0.028, 7);
    if (k > 0) s.at([0.36, 0.36, -0.3], () => { s.spin('dark', [[0.12, 0], [0.13, -0.01], [0.145, 0], [0.13, 0.01], [0.12, 0]], 20, [0.08, 0, 0]).rod('steel', [0, 0, 0], [0.1, 0, 0], 0.016, 7).rod('steel', [0.08, -0.12, 0], [0.08, 0.12, 0], 0.01, 5).rod('wood', [0.08, 0.12, 0], [0.16, 0.12, 0], 0.017, 7); });
  });
  s.at([0, -0.18, -0.6], () => {
    s.slab('canvas', [0, 0.02, 0], [0.4, 0.06, 0.34], 0.025).slab('canvas', [0, 0.24, -0.2], [0.38, 0.34, 0.05], [-0.15, 0, 0], 0.02).rod('dark', [0, -0.78, 0], [0, 0, 0], 0.04, 9);
    for (const x of [-0.18, 0.18]) s.slab('steel', [x, -0.36, 0.42], [0.12, 0.02, 0.22], [-0.5, 0, 0]);
  });
  const face = (deg: number, r: number, y: number): V3 => [Math.sin((deg * Math.PI) / 180) * r, y, Math.cos((deg * Math.PI) / 180) * r];
  for (const k of [1, -1]) {
    const c = crossBars(0.26), at = face(k * 120, 1.05, 0.74), nr: V3 = [k * 0.87, 0.2, -0.5], ur: V3 = [-0.5, 0, -k * 0.87];
    stamp(s, 'black', digits('52', 0.24), face(k * 80, 1.05, 0.74), [k, 0.2, 0.14], [0.17, 0, -k * 0.98], skin, 0.006);
    stamp(s, 'white', c.white, at, nr, ur, skin, 0.006);
    stamp(s, 'black', c.black, at, nr, ur, skin, 0.006);
  }
}
function magazine(s: Shop): void {
  s.slab('dark', [0, 0.18, 0], [0.045, 0.26, 0.17], [0.12, 0, 0], 0.008).slab('steel', [0, 0.31, -0.012], [0.03, 0.02, 0.12], [0.12, 0, 0]);
}

const standing: Seat['pose']['feet'] = [[0.12, -0.82, 0.0], [-0.13, -0.82, -0.04]];
const MEN: readonly Seat[] = [
  {
    group: 'turret', tag: 'gunner', at: [0, -0.02, -0.54], face: 'brandt', outfit: 'gunner',
    pose: { left: { at: [0.47, 0.5, 0.24], along: [-0.1, 0.45, 1], palm: [0, -1, 0.45], around: 0.018 }, right: { at: [-0.13, 0.13, 0.33], along: [0.15, -0.1, 1], palm: [0, -1, -0.1] }, feet: [[0.18, -0.4, 0.33], [-0.18, -0.4, 0.33]] },
    follow: (p, s) => { p.nod = (p.nod ?? 0) - s.gunPitch * 0.55; p.lean = -s.gunPitch * 0.12; },
  },
  { group: 'turret', tag: 'loader', at: [0.6, 0.0, -0.16], yaw: -0.35, face: 'hale', outfit: 'gunner', pose: { look: -0.1, nod: 0.18, left: { at: [0.12, 0.36, 0.36], along: [-0.4, 0.1, 1], palm: [-1, 0.1, 0], around: 0.03 }, right: { at: [-0.16, 0.3, 0.36], along: [0.4, 0.1, 1], palm: [1, 0.1, 0], around: 0.03 }, feet: standing } },
  { group: 'turret', tag: 'loader2', at: [-0.6, 0.0, -0.16], yaw: 0.35, face: 'veit', outfit: 'loader', pose: { look: 0.35, left: { at: [0.14, 0.26, 0.36], along: [-0.4, 0.1, 1], palm: [-1, 0.1, 0], around: 0.03 }, right: { at: [-0.12, 0.36, 0.34], along: [0.4, 0.1, 1], palm: [1, 0.1, 0], around: 0.03 }, feet: standing } },
];

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.both(() => {
      s.slab('base', [0.4, 0, 0.02], [0.03, 0.42, 0.62], 0.02);
      s.slab('base', [0.05, 0, 0.42], [0.12, 0.36, 0.05]).slab('base', [0.22, 0, 0.42], [0.38, 0.05, 0.06], 0.01);
    });
    for (const [x, y] of FLAK_BARRELS) {
      const k = Math.sign(x);
      s.slab('dark', [x, y, -0.18], [0.085, 0.115, 0.74], 0.012).slab('steel', [x, y + 0.062, -0.1], [0.05, 0.014, 0.46]).slab('dark', [x, y, -0.58], [0.06, 0.09, 0.1], 0.015);
      s.slab('steel', [x, y - 0.02, 0.24], [0.1, 0.1, 0.14], 0.012);
      s.at([x + k * 0.12, y, -0.1], [0, 0, k * -1.35], () => { s.slab('dark', [0, 0.03, 0], [0.045, 0.25, 0.17], 0.008); });
      s.rod('steel', [x + k * 0.045, y + 0.03, -0.32], [x + k * 0.11, y + 0.03, -0.32], 0.012, 6);
    }
    s.rod('dark', [0, 0.16, -0.05], [0, 0.42, -0.3], 0.018, 7).slab('dark', [0, 0.44, -0.3], [0.2, 0.13, 0.16], 0.02).slab('lens', [0, 0.45, -0.212], [0.11, 0.07, 0.01]);
    for (const r of [0.05, 0.09]) s.lathe('gun', 'steel', [[r - 0.004, 0], [r, -0.004], [r + 0.004, 0], [r, 0.004], [r - 0.004, 0]], [0, 0.62, -0.24], 18);
    s.rod('steel', [0, 0.5, -0.24], [0, 0.71, -0.24], 0.005, 5).rod('steel', [-0.09, 0.62, -0.24], [0.09, 0.62, -0.24], 0.005, 5);
  });
  for (const [x, y] of FLAK_BARRELS) {
    s.lathe('barrel', 'dark', [[0.034, 0.28], [0.036, 0.4], [0.03, 0.44], [0.027, 0.5], [0.022, muzzle - 0.24], [0.022, muzzle - 0.2]], [x, y, 0], 14);
    s.lathe('barrel', 'dark', [[0.026, muzzle - 0.2], [0.028, muzzle - 0.17], [0.044, muzzle - 0.01], [0.044, muzzle], [0.036, muzzle], [0.012, muzzle - 0.14], [0, muzzle - 0.14]], [x, y, 0], 14);
    for (let i = 0; i < 3; i++) s.lathe('barrel', 'dark', [[0.029, 0.56 + i * 0.05], [0.033, 0.57 + i * 0.05], [0.029, 0.58 + i * 0.05]], [x, y, 0], 12);
  }
}

export function buildWirbelwind(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates, (p) => (p.group === 'hull' ? paste(p) : undefined));
  rolled(s, [0.1, 1.775, -2.03], 1.3, 0.095, [0, 0, 0], 'tarp', 3);
  tarp(s, [-0.98, 1.71, 1.32], [0.42, 0.12, 0.3], [0, 0.1, 0], 'canvas');
  bucket(s, [-0.42, 0.66, -2.78], [0, 0.4, 0], 'dark');
  hull(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    men: MEN,
    stains: [[0.62, 1.22, -2.95, 0.42], [0, 2.28, 1.9, 0.4], [0.3, 1.7, -1.4, -0.3]],
    running: {
      ...pz4Running(),
      sprocket: { y: 0.72, z: 2.28, r: 0.318 }, sprocketGeo: sprocket({ r: 0.305, tip: 0.368, n: 18, x: 0.155, w: 0.035, hub: 0.11, holes: 8, bolts: 12, cap: 0.05, out: 0.18 }),
      idler: { y: 0.6, z: -2.42, r: 0.27 }, idlerGeo: twinWheel(0.27, 0.06, 0.14, { hub: 0.07, tyre: 0, bolts: 6, ribs: 7, cap: 0.04, seg: 26 }),
    },
  };
}
