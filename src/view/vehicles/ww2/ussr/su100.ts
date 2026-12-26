import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { SU100, su100Front, su100HalfW } from '../../../../content/ww2/ussr/su100.ts';
import { T34H, t34HalfW } from '../../../../content/ww2/ussr/t34.ts';
import type { VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { spareLink, type LinkOptions } from '../running.ts';
import { castSkin, Shop } from '../shop.ts';
import { bucket, clip, log, rolled, tarp } from '../stow.ts';
import { t34Cupola, t34Drum, t34Engine, t34Fender, t34FinalDrives, t34Running } from './t34.ts';

const HALF = Math.PI / 2, GLACIS = 0.6981, LEAN = 1.1659, FENDER = 1.011;
const { roof: ROOF, rear: REAR, nose, noseZ, gun: GUN, cupola: CUPOLA, bulge } = SU100, { floor, deck, wide } = T34H, TOP = su100Front(ROOF), W = su100HalfW(ROOF), DECK = t34HalfW(deck);
const SPARE: LinkOptions = { w: 0.5, pitch: 0.172, t: 0.024, horns: [], hornH: 0, bars: 'waffle', spare: true };

function bow(s: Shop) {
  s.at([0.58, 1.465, su100Front(1.465)], [GLACIS, 0, 0], () => {
    s.slab('cast', [0, 0.02, 0], [0.56, 0.05, 0.67], 0.03).slab('cast', [0, 0.05, 0.05], [0.47, 0.05, 0.42], 0.03);
    for (const x of [-0.115, 0.115]) {
      s.slab('cast', [x, 0.1, -0.11], [0.2, 0.11, 0.17], [0.3, 0, 0], 0.025).slab('lens', [x, 0.105, -0.018], [0.14, 0.04, 0.012], [0.3, 0, 0]);
      s.slab('cast', [x, 0.165, -0.1], [0.21, 0.018, 0.2], [0.3, 0, 0], 0.006);
    }
    for (const x of [-0.2, -0.07, 0.07, 0.2]) s.rod('cast', [x - 0.045, 0.055, -0.3], [x + 0.045, 0.055, -0.3], 0.032, 10);
    for (const x of [-0.2, 0.2]) s.bolt([x, 0.045, 0.27], [0, 1, 0], 0.03, 0.02);
    s.slab('paint', [0, 0.02, 0.4], [0.56, 0.045, 0.045], 0.008);
  });
  s.at([0.42, 1.79, su100Front(1.79)], [GLACIS, 0, 0], () => { s.path('cast', [[-0.075, 0, -0.08], [-0.075, 0.04, 0.03], [0, 0.05, 0.08], [0.075, 0.04, 0.03], [0.075, 0, -0.08]], 0.022, 8, 0.5); });
  s.at([-0.89, 1.68, su100Front(1.68)], [GLACIS, 0, 0], () => { s.turn('cast', [[0.05, 0], [0.045, 0.02], [0, 0.025]], 14).slab('dark', [0, 0.025, 0], [0.05, 0.006, 0.014]); });
  s.at([0, 0.965, su100Front(0.965)], [GLACIS, 0, 0], () => {
    for (let i = 0; i < 7; i++) s.at([(i - 3) * 0.176, 0.03, -0.01], [0, HALF, 0], () => { spareLink(s, i % 2 ? { ...SPARE, horns: [0], hornH: 0.09, hornW: 0.07 } : SPARE); });
    for (const x of [-0.45, 0.45]) s.slab('paint', [x, 0.05, 0.255], [0.09, 0.05, 0.05], 0.01);
  });
  s.weld([-T34H.tub, nose, noseZ + 0.004], [T34H.tub, nose, noseZ + 0.004], 0.014).rod('cast', [-T34H.tub, nose - 0.012, noseZ - 0.01], [T34H.tub, nose - 0.012, noseZ - 0.01], 0.03, 10);
  s.weld([-W, ROOF, TOP], [W, ROOF, TOP], 0.012);
  s.both(() => {
    s.at([0.72, 1.06, su100Front(1.06)], [GLACIS, 0, 0], () => {
      s.slab('steel', [0, 0.035, 0], [0.1, 0.07, 0.16], 0.02).path('steel', [[0, 0.06, 0.02], [0, 0.15, 0.02], [0, 0.17, -0.06], [0, 0.12, -0.1]], 0.024, 8, 0.4);
      s.turn('cast', [[0.05, 0], [0.045, 0.02], [0, 0.025]], 14, [0.04, 0, 0.2]);
    });
    t34Fender(s);
    s.weld([wide, floor + 0.01, su100Front(floor)], [W, ROOF, TOP], 0.014).weld([W, ROOF, TOP], [W, ROOF, REAR], 0.011).weld([W, ROOF, REAR], [su100HalfW(deck), deck, REAR], 0.011);
    s.weld([DECK, deck, REAR], [DECK, deck, T34H.ring], 0.01).weld([DECK, deck, T34H.ring], [t34HalfW(1.5), 1.503, T34H.tailZ], 0.01).weld([t34HalfW(1.5), 1.503, T34H.tailZ], [wide, 1, -2.97], 0.012);
    s.slab('paint', [1.17, 1.004, 2.77], [0.5, 0.012, 0.36]);
  });
}

function mount(s: Shop) {
  const [x, y] = GUN;
  s.at([x, 1.555, su100Front(1.555)], [GLACIS, 0, 0], () => {
    s.slab('cast', [0.01, 0.025, 0], [0.98, 0.07, 1.22], 0.03);
    s.bolts([-0.4, 0.06, -0.56], [0.42, 0.06, -0.56], 5, [0, 1, 0], 0.03, 0.024).bolts([-0.36, 0.06, 0.56], [0.36, 0.06, 0.56], 4, [0, 1, 0], 0.03, 0.024);
    for (const k of [-0.44, 0.45]) s.bolts([k, 0.06, -0.42], [k, 0.06, 0.4], 6, [0, 1, 0], 0.03, 0.024);
  });
  const ring = (z: number, w: number, top: number, low: number): V3[] => Array.from({ length: 20 }, (_, i): V3 => {
    const a = (i / 20) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), p = 0.62;
    return [x + Math.sign(c) * Math.abs(c) ** p * w, y + (q > 0 ? Math.abs(q) ** p * (top - y) : -(Math.abs(q) ** p) * (y - low)), z];
  });
  s.add('hull', 'cast', castSkin([ring(1.45, 0.45, 1.935, 1.12), ring(1.8, 0.45, 1.935, 1.12), ring(2.06, 0.435, 1.925, 1.13), ring(2.2, 0.41, 1.9, 1.15), ring(2.22, 0.37, 1.86, 1.19), ring(2.12, 0.34, 1.83, 1.22)], 1, 2));
  s.slab('paint', [x, 1.94, 2.14], [0.74, 0.02, 0.56], 0.006).slab('paint', [x, 1.9, 2.425], [0.74, 0.11, 0.018], [-0.35, 0, 0], 0.005);
  for (const k of [1, -1]) s.leaf('paint', k > 0 ? [[x + 0.37, 1.945, 1.88], [x + 0.415, 1.68, 1.98], [x + 0.415, 1.68, 2.38], [x + 0.37, 1.945, 2.42]].map((p) => p as unknown as V3) : [[x - 0.37, 1.945, 2.42], [x - 0.415, 1.68, 2.38], [x - 0.415, 1.68, 1.98], [x - 0.37, 1.945, 1.88]].map((p) => p as unknown as V3), 0.012);
  s.eye([x, 1.95, 1.8], [0, 0, 0], 0.05, 0.02, 'cast');
  for (const k of [-0.2, 0.2]) s.rod('paint', [x + k - 0.06, 1.955, 1.86], [x + k + 0.06, 1.955, 1.86], 0.018, 7);
}

function casemate(s: Shop) {
  const [cx, cy, cz] = CUPOLA;
  s.lathe('hull', 'cast', [[bulge, 0], [bulge, 0.62]], [cx, 1.36, cz], [-HALF, 0, 0], 32);
  s.at([cx, cy, cz], () => { t34Cupola(s); });
  s.turn('paint', [[0.46, 0], [0.46, 0.02], [0.44, 0.028], [0.4, 0.028]], 32, [cx, ROOF, cz]);
  s.at([0.255, ROOF, 1.065], () => {
    s.slab('paint', [0, 0.014, 0.165], [0.64, 0.028, 0.31], 0.012).slab('paint', [0, 0.014, -0.165], [0.64, 0.028, 0.31], 0.012);
    for (const z of [-0.335, 0.335]) for (const x of [-0.19, 0.19]) s.rod('paint', [x - 0.07, 0.026, z], [x + 0.07, 0.026, z], 0.024, 8);
    s.turn('paint', [[0.115, 0.02], [0.11, 0.045], [0.075, 0.05], [0.07, 0.13], [0, 0.135]], 18, [0.16, 0, 0]).slab('lens', [0.16, 0.1, 0.068], [0.09, 0.045, 0.01]);
    s.handle([-0.18, 0.028, 0.1], [-0.05, 0.028, 0.1], [0, 1, 0], 0.03);
  });
  s.at([0.09, ROOF, 0.27], () => {
    s.slab('paint', [0, 0.014, -0.01], [0.74, 0.028, 0.55], 0.012);
    for (const x of [-0.22, 0.2]) s.slab('paint', [x, 0.035, 0.29], [0.13, 0.03, 0.15], 0.01).rod('paint', [x - 0.07, 0.045, 0.28], [x + 0.07, 0.045, 0.28], 0.025, 8);
    s.turn('dark', [[0.035, 0.028], [0.035, 0.036], [0, 0.038]], 12, [0.05, 0, -0.1]).handle([-0.1, 0.028, -0.18], [0.06, 0.028, -0.18], [0, 1, 0], 0.03);
  });
  s.slab('paint', [-0.22, ROOF + 0.012, 1.03], [0.2, 0.024, 0.64], 0.008).slab('dark', [-0.06, ROOF + 0.03, 1.1], [0.05, 0.04, 0.16]);
  for (const [x, z] of [[-0.77, 0.2], [-0.47, 0.36]] as const) s.at([x, ROOF, z], () => {
    s.turn('cast', [[0.19, 0], [0.185, 0.02], [0.15, 0.035], [0.135, 0.09], [0.115, 0.15], [0.06, 0.19], [0, 0.2]], 24);
    for (let i = 0; i < 6; i++) s.bolt([Math.cos(i * 1.047) * 0.168, 0.024, Math.sin(i * 1.047) * 0.168], [0, 1, 0], 0.013);
  });
  s.both(() => { s.eye([0.93, ROOF, REAR + 0.1], [0, -0.6, 0], 0.045, 0.015); });
  s.bolts([-0.95, ROOF + 0.001, REAR + 0.035], [0.95, ROOF + 0.001, REAR + 0.035], 12, [0, 1, 0], 0.012);
  s.whip([0.82, ROOF, 0.55], 1.6, 0.1);

  s.at([su100HalfW(1.5), 1.5, 0.4], [0, 0, -LEAN], () => { s.handle([-0.06, 0, 0.55], [-0.06, 0, 0.02], [0, 1, 0], 0.06, 0.012); });
  s.at([su100HalfW(1.62), 1.62, 1.45], [0, 0, -LEAN], () => { s.handle([0, 0, 0.12], [0, 0, -0.2], [0, 1, 0], 0.05, 0.011); });
  s.lamp([1.28, 1.51, 1.86], 0.1).rod('paint', [1.28, 1.42, 1.85], [1.24, 1.25, 1.85], 0.016, 6).slab('paint', [1.24, 1.25, 1.85], [0.1, 0.06, 0.08], [0, 0, 0.4], 0.01);
  s.lathe('hull', 'dark', [[0, -0.12], [0.04, -0.1], [0.03, 0], [0.04, 0.06], [0.06, 0.1], [0.05, 0.1]], [1.36, 1.2, 1.75], 14);
  s.at([1.39, FENDER, 0.86], () => {
    s.slab('paint', [0, 0.115, 0], [0.2, 0.21, 1.3], 0.01).slab('paint', [0, 0.226, 0], [0.225, 0.018, 1.33], 0.005);
    for (const z of [-0.45, 0.45]) s.slab('dark', [0.108, 0.18, z], [0.014, 0.09, 0.04]);
  });
  log(s, [-1.4, FENDER + 0.09, 1.95], [-1.4, FENDER + 0.09, 0.55], 0.085);
  s.at([-1.36, FENDER + 0.03, 0], () => { for (let i = 0; i < 3; i++) s.at([0, 0, 0.3 - i * 0.18], () => { spareLink(s, { ...SPARE, w: 0.28 }); }); });
  s.at([-su100HalfW(1.35), 1.35, 0.2], [0, 0, LEAN], () => { s.tool('shovel', [0.05, 0.035, 0.05]).tool('bar', [-0.06, 0.03, 0.15]); for (const z of [-0.3, 0.3]) clip(s, [-0.06, 0.005, z]); });
  s.cable([[1.45, FENDER + 0.03, 2.3], [1.38, FENDER + 0.03, 1.9], [1.44, FENDER + 0.03, 1.6]], 0.014);
  for (const k of [1, -1]) for (const z of [-0.62, -1.72]) s.at([0, 0.03, z], [0, 0, 0], () => { t34Drum(s, k, 0); }, [1, 1, 1.24]);
  rolled(s, [0, deck + 0.13, REAR - 0.17], 1.35, 0.1, [0, 0, 0], 'tarp', 3);
  tarp(s, [0.62, deck + 0.01, -0.42], [0.36, 0.13, 0.26], [0, 0, 0], 'canvas');
  bucket(s, [-1.12, 1.13, -2.99], [0, 1.2, 0], 'dark');

  for (const [k, y, z] of [[1, 1.76, 1.05], [-1, 1.5, 1.68]] as const) stamp(s, 'white', digits('318', 0.26), [k * su100HalfW(y), y, z], [k, 0.4286, 0], [0, 0, -k], undefined, 0.006);
}

function piece(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.at([0, 0, 0], [0, 0, 0], () => {
      s.lathe('gun', 'cast', [[0.3, 0.02], [0.375, 0.1], [0.4, 0.22], [0.385, 0.34], [0.335, 0.45], [0.25, 0.55], [0.2, 0.64], [0.19, 0.7]], 36);
    }, [1, 0.88, 1]);
    s.lathe('gun', 'cast', [[0.19, 0.66], [0.2, 0.69], [0.2, 0.735], [0.12, 0.74]], 28);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.52; s.rod('cast', [Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0.6], [Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0.755], 0.034, 8, 0.028); }
    s.lathe('gun', 'dark', [[0.035, 0.4], [0.035, 0.42], [0, 0.42]], [0.29, 0.02, 0], 12).lathe('gun', 'cast', [[0.055, 0.3], [0.05, 0.41], [0.035, 0.415]], [0.29, 0.02, 0], 14);
    s.path('cast', [[0, 0.33, 0.36], [0, 0.375, 0.42], [0, 0.35, 0.5], [0, 0.26, 0.53]], 0.018, 7, 0.4);
  });
  s.lathe('barrel', 'paint', [[0.12, 0.7], [0.12, 0.76], [0.1, 1.13], [0.097, 1.14], [0.069, muzzle - 0.1], [0.073, muzzle - 0.095], [0.073, muzzle - 0.01], [0.069, muzzle], [0.05, muzzle]], 28);
  s.lathe('barrel', 'dark', [[0.05, muzzle], [0.05, muzzle - 0.4], [0, muzzle - 0.4]], 18);
}

export function buildSU100(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  bow(s);
  mount(s);
  casemate(s);
  t34Engine(s);
  t34FinalDrives(s);
  piece(s, def.gun.barrelLength);
  return {
    groups: s.build(), running: t34Running(),
    stains: [[0.62, 1.24, -3, 0.55], [-0.62, 1.24, -3, 0.55], [GUN[0], GUN[1], GUN[2] + def.gun.barrelLength, 0.3], [0.2, 1.55, -1.7, -0.35]],
  };
}
