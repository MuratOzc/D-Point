import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { SU100, su100Front, su100HalfW } from '../../../../content/ww2/ussr/su100.ts';
import { T34H, t34HalfW } from '../../../../content/ww2/ussr/t34.ts';
import type { VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { spareLink, type LinkOptions } from '../running.ts';
import { castSkin, lidSkin, Shop } from '../shop.ts';
import { clip } from '../stow.ts';
import { piece, su100Mount } from './su100gun.ts';
import { mk4, t34Cupola, t34Drum, t34Engine, t34Fender, t34Rear } from './t34.ts';
import { t34Running } from './t34gear.ts';

const HALF = Math.PI / 2, GLACIS = Math.atan(1 / 1.24), SLOPE = 0.37, LEAN = Math.atan(1 / SLOPE), FENDER = T34H.floor + 0.006;
const { roof: ROOF, rear: REAR, nose, noseZ, gun: GUN, cupola: CUPOLA, bulge } = SU100, { floor, deck, wide, tub } = T34H, TOP = su100Front(ROOF), W = su100HalfW(ROOF), DECK = t34HalfW(deck);
const SPARE: LinkOptions = { w: 0.34, pitch: 0.172, t: 0.03, horns: [], hornH: 0, bars: 'waffle', spare: true };

function hatch(s: Shop) {
  s.at([0.58, 1.44, su100Front(1.44)], [GLACIS, 0, 0], () => {
    const lid = (w: number, d: number, y: number): V3[] => [[-w, y, -d], [-w, y, d - 0.1], [-w + 0.03, y, d - 0.03], [-w + 0.1, y, d], [w - 0.1, y, d], [w - 0.03, y, d - 0.03], [w, y, d - 0.1], [w, y, -d]];
    s.add('hull', 'cast', castSkin([lid(0.28, 0.32, 0), lid(0.28, 0.32, 0.034), lid(0.265, 0.305, 0.05), lid(0.02, 0.02, 0.054)], 1, 1).toNonIndexed());
    const hood = (z: number, y: number, w: number): V3[] => [[-w, 0.02, z], [-w, y * 0.75, z], [-w * 0.8, y, z], [-0.02, y, z], [0, y * 0.86, z], [0.02, y, z], [w * 0.8, y, z], [w, y * 0.75, z], [w, 0.02, z]];
    s.add('hull', 'cast', castSkin([hood(0.075, 0.115, 0.235), hood(-0.02, 0.135, 0.24), hood(-0.16, 0.11, 0.24), hood(-0.27, 0.04, 0.23)], 1, 1).toNonIndexed());
    s.slab('dark', [0, 0.066, 0.072], [0.43, 0.08, 0.008], 0);
    for (const x of [-0.12, 0.12]) s.slab('lens', [x, 0.07, 0.078], [0.17, 0.045, 0.006], 0);
    for (let i = 0; i < 5; i++) s.rod('cast', [i * 0.115 - 0.255, 0.05, -0.33], [i * 0.115 - 0.205, 0.05, -0.33], 0.026, 8);
    s.slab('paint', [0, 0.024, 0.41], [0.56, 0.045, 0.036], 0.008);
  });
}

function bow(s: Shop) {
  hatch(s);
  s.at([0.42, 1.78, su100Front(1.78)], [GLACIS, 0, 0], () => { s.path('cast', [[-0.075, 0, -0.08], [-0.075, 0.03, 0.03], [0, 0.04, 0.08], [0.075, 0.03, 0.03], [0.075, 0, -0.08]], 0.022, 8, 0.5); });
  s.at([-0.89, 1.68, su100Front(1.68)], [GLACIS, 0, 0], () => { s.turn('cast', [[0.05, 0], [0.045, 0.02], [0, 0.025]], 14).slab('dark', [0, 0.025, 0], [0.05, 0.006, 0.014]); });
  s.at([0, 0.93, su100Front(0.93)], [GLACIS, 0, 0], () => {
    for (let i = 0; i < 7; i++) s.at([(i - 3) * 0.176, 0.035, -0.01], [0, HALF, 0], () => { spareLink(s, i % 2 ? { ...SPARE, w: 0.4, horns: [0], hornH: 0.09, hornW: 0.07 } : { ...SPARE, w: 0.4 }); });
    for (const x of [-0.45, 0.45]) s.slab('paint', [x, 0.04, 0.215], [0.09, 0.05, 0.05], 0.01);
  });
  s.rod('cast', [-tub, nose - 0.004, noseZ - 0.008], [tub, nose - 0.004, noseZ - 0.008], 0.022, 9).weld([-W, ROOF, TOP], [W, ROOF, TOP], 0.012);
  s.both(() => {
    s.at([0.75, 1.1, su100Front(1.1)], [GLACIS, 0, 0], () => {
      s.slab('steel', [0, 0.018, 0.06], [0.13, 0.036, 0.24], 0.015).path('steel', [[0, 0.03, 0.15], [0, 0.1, 0.13], [0, 0.11, 0.02], [0, 0.07, -0.07]], 0.034, 9, 0.5).slab('steel', [0, 0.03, -0.13], [0.1, 0.05, 0.05], 0.012);
      s.turn('cast', [[0.05, 0], [0.045, 0.02], [0, 0.025]], 14, [0.05, 0, 0.24]);
    });
    t34Fender(s);
    s.weld([wide, floor + 0.01, su100Front(floor)], [W, ROOF, TOP], 0.014).weld([W, ROOF, TOP], [W, ROOF, REAR], 0.011).weld([W, ROOF, REAR], [su100HalfW(deck), deck, REAR], 0.011).weld([DECK, deck, REAR], [su100HalfW(deck), deck, REAR], 0.01);
  });
}

function roof(s: Shop) {
  const lid = (x: number, z: number, w: number, d: number) => { s.slab('paint', [x, ROOF + 0.014, z], [w, 0.036, d], 0.014); };
  lid(0.115, 1.06, 0.345, 0.6);
  lid(0.465, 1.06, 0.33, 0.6);
  for (const x of [-0.07, 0.64]) for (const z of [0.9, 1.26]) s.slab('paint', [x, ROOF + 0.028, z], [0.07, 0.026, 0.15], 0.006).rod('paint', [x, ROOF + 0.044, z - 0.07], [x, ROOF + 0.044, z + 0.07], 0.018, 7);
  mk4(s, [0.42, ROOF + 0.028, 1.13]);
  lid(0.11, 0.25, 0.74, 0.6);
  s.slab('paint', [0.11, ROOF - 0.03, REAR - 0.018], [0.74, 0.1, 0.034], 0.01);
  for (const x of [-0.12, 0.34]) s.slab('paint', [x, ROOF + 0.034, 0.56], [0.19, 0.034, 0.15], 0.01).rod('paint', [x - 0.09, ROOF + 0.055, 0.56], [x + 0.09, ROOF + 0.055, 0.56], 0.02, 7);
  s.turn('dark', [[0.035, 0.03], [0.035, 0.04], [0, 0.042]], 12, [0.1, ROOF, 0.1]);
  s.slab('paint', [-0.23, ROOF + 0.012, 1.03], [0.24, 0.024, 0.62], 0.008);
  for (const [x, z] of [[-0.76, 0.19], [-0.46, 0.38]] as const) s.at([x, ROOF, z], () => {
    s.turn('cast', [[0.215, -0.01], [0.215, 0.012], [0.182, 0.02], [0.18, 0.055], [0.165, 0.095], [0.12, 0.148], [0.06, 0.188], [0, 0.198]], 28);
    for (const a of [-1.9, 1.2, 2.9]) s.at([0, 0, 0], [0, a, 0], () => { s.slab('dark', [0, 0.05, 0.166], [0.17, 0.05, 0.035], 0.006); });
  });
  s.path('paint', [[-0.97, ROOF, 0.02], [-0.97, ROOF + 0.06, 0.02], [-0.97, ROOF + 0.06, 0.36], [-0.97, ROOF, 0.36]], 0.013, 6, 0.08, 3);
  s.bolts([0.62, ROOF, REAR + 0.035], [0.93, ROOF, REAR + 0.035], 4, [0, 1, 0], 0.014).whip([0.86, ROOF, 0.55], 1.6, 0.1);
}

function casemate(s: Shop) {
  const [cx, cy, cz] = CUPOLA;
  const ring = (y: number, deep: number, q = 1): V3[] => Array.from({ length: 36 }, (_, i): V3 => { const a = (-i / 18) * Math.PI; return [cx + Math.cos(a) * bulge * q, y, cz + Math.sin(a) * deep]; });
  s.add('hull', 'cast', castSkin([ring(1.42, 0.12, 0.96), ring(1.44, 0.2), ring(1.82, bulge), ring(ROOF + 0.02, bulge)], 1, 1)).add('hull', 'cast', lidSkin(ring(1.42, 0.12, 0.96)));
  s.at([cx, cy, cz], () => { t34Cupola(s, [0.13, 0.21, 0.24]); });
  s.path('paint', [-0.95, -0.8, -0.4, 0, 0.4, 0.8, 0.95].map((a, i): V3 => { const q = i % 6 ? 0.475 : 0.4; return [cx - Math.cos(a) * q, 1.67, cz + Math.sin(a) * q]; }), 0.014, 6, 0.4, 3);
  s.slab('paint', [-1.13, 1.905, cz + 0.42], [0.2, 0.1, 0.045], 0.01).lathe('hull', 'paint', [[0.052, -0.14], [0.062, -0.14], [0.062, 0.14], [0.05, 0.14], [0.045, 0.1], [0, 0.1]], [-1.24, 1.905, cz + 0.44], 16).slab('paint', [-1.2, 1.82, cz + 0.42], [0.17, 0.034, 0.12], 0.006);

  const wall = (y: number, z: number, k: number, f: () => void) => s.at([k * su100HalfW(y), y, z], [0, 0, -k * LEAN], f);
  wall(1.5, 0.4, 1, () => { s.handle([-0.06, 0, 0.4], [-0.06, 0, -0.1], [0, 1, 0], 0.06, 0.012); });
  wall(1.62, 1.2, 1, () => { s.handle([0, 0, 0.12], [0, 0, -0.2], [0, 1, 0], 0.05, 0.011); });
  s.lamp([1.24, 1.54, 1.84], 0.11).slab('paint', [1.21, 1.38, 1.8], [0.036, 0.2, 0.08], [0, 0, 0.2], 0.008);
  s.lathe('hull', 'dark', [[0, -0.12], [0.04, -0.1], [0.03, 0], [0.04, 0.06], [0.06, 0.1], [0.05, 0.1]], [1.33, 1.3, 1.8], 14).slab('paint', [1.26, 1.29, 1.78], [0.12, 0.036, 0.06], 0.008);
  s.slab('paint', [1.4, FENDER + 0.075, 0.85], [0.18, 0.15, 1.3], 0.01).slab('paint', [1.4, FENDER + 0.157, 0.85], [0.2, 0.018, 1.33], 0.005);
  for (const z of [0.4, 1.3]) s.slab('dark', [1.495, FENDER + 0.12, z], [0.014, 0.08, 0.04]);
  for (let i = 0; i < 8; i++) s.at([-1.4, FENDER + 0.034, 1.36 - i * 0.178], () => { spareLink(s, { ...SPARE, w: 0.2 }); });
  wall(1.36, 0.22, -1, () => { s.tool('shovel', [0.05, 0.035, 0.0]).tool('bar', [-0.06, 0.03, 0.1]); for (const z of [-0.22, 0.2]) clip(s, [-0.06, 0.005, z]); });
  s.cable([[1.42, FENDER + 0.02, 2.75], [1.36, FENDER + 0.02, 2.3], [1.42, FENDER + 0.02, 1.7]], 0.014);
  for (const k of [1, -1]) for (const z of [-0.63, -1.76]) t34Drum(s, k, z);
  for (const [k, y, z] of [[1, 1.76, 0.8], [-1, 1.55, 1.62]] as const) stamp(s, 'white', digits('318', 0.26), [k * su100HalfW(y), y, z], [k, SLOPE, 0], [0, 0, -k], undefined, 0.006);
}

export function buildSU100(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  bow(s);
  su100Mount(s, GLACIS);
  roof(s);
  casemate(s);
  t34Engine(s, REAR);
  t34Rear(s);
  piece(s, def.gun.barrelLength);
  return {
    groups: s.build(), running: t34Running(),
    stains: [[0.51, 1.08, -2.75, 0.5], [-0.51, 1.08, -2.75, 0.5], [GUN[0], GUN[1], GUN[2] + def.gun.barrelLength, 0.3], [0.2, 1.7, -1.7, -0.35]],
  };
}
