import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { KV2_BOX, KV2_SHIELD, KV2_TURRET } from '../../../../content/ww2/ussr/kv2.ts';
import type { VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { castSkin, shieldSkin, Shop } from '../shop.ts';
import { kvGear } from './kvgear.ts';
import { kvHull } from './kvhull.ts';
import { ruled, type Pair } from '../skin.ts';

const HALF = Math.PI / 2, TOP = 1.415, REAR = -1.64, FRONT = 1.005;

const flank = (s: Shop, pts: readonly [number, number][], y0: number, y1: number) => { ruled(s, 'paint', pts.map(([x, z]): Pair => [x, y0, z, x, y1, z])); };

function box(s: Shop) {
  ruled(s, 'cast', KV2_BOX.map(([y, z, l, r]): Pair => [l, y, z, r, y, z]).reverse(), 4);
  ruled(s, 'cast', KV2_BOX.map(([y, z, l]): Pair => [l, y, 0.5, l, y, z]).reverse(), 4);
  ruled(s, 'cast', KV2_BOX.map(([y, z, , r]): Pair => [r, y, z, r, y, 0.5]).reverse(), 4);
}

function cheek(s: Shop) {
  const ring = (x: number, r: number, back: number): V3[] => {
    const out = Array.from({ length: 13 }, (_, i): V3 => { const a = ((52 - i * 8.6) * Math.PI) / 180; return [x, 0.88 + Math.sin(a) * r * 0.99, 0.82 + Math.cos(a) * r]; });
    return [[x, out[0]![1], back], ...out, [x, out[12]![1], back]];
  };
  s.add('turret', 'cast', castSkin([ring(0.345, 0.6, 0.98), ring(0.345, 0.635, 0.98), ring(0.36, 0.645, 0.98), ring(0.42, 0.64, 0.98), ring(0.49, 0.6, 0.98), ring(0.53, 0.52, 0.98), ring(0.545, 0.4, 0.98), ring(0.545, 0.2, 0.98)], 1, 2));
}

function roof(s: Shop) {
  s.both(() => {
    s.at([0.55, TOP, 0.72], () => {
      s.turn('cast', [[0.105, 0], [0.1, 0.02], [0.088, 0.03], [0.086, 0.11], [0.07, 0.155], [0.04, 0.178], [0, 0.185]], 22);
      s.slab('dark', [0, 0.1, 0.082], [0.028, 0.07, 0.014], 0.004);
    });
    s.handle([0.64, TOP, 0.5], [0.72, TOP, 0.17], [0, 1, 0], 0.075, 0.015);
    s.at([0.76, TOP, -0.62], [0, HALF, 0], () => { hood(s); });
  });
  s.at([0.45, TOP, -1.44], [0, Math.PI, 0], () => { hood(s); });
  s.at([-0.33, TOP, -0.72], () => {
    s.turn('paint', [[0.3, 0], [0.3, 0.02], [0.28, 0.036], [0, 0.044]], 30).rod('paint', [-0.1, 0.03, -0.31], [0.1, 0.03, -0.31], 0.024, 8).handle([-0.07, 0.04, 0.1], [0.07, 0.04, 0.1], [0, 1, 0], 0.03);
  });
  s.at([0, TOP + 0.02, REAR + 0.02], () => { s.eye([0, 0.02, 0], [0, 0, 0], 0.055, 0.02, 'cast').slab('cast', [0, -0.05, -0.03], [0.05, 0.12, 0.05], 0.01); });
}
function hood(s: Shop) {
  s.slab('cast', [0, 0.012, -0.02], [0.24, 0.024, 0.24], 0.006).slab('cast', [0, 0.052, 0.0], [0.2, 0.03, 0.22], [-0.22, 0, 0], 0.01);
  for (const x of [-0.09, 0.09]) s.slab('cast', [x, 0.04, 0.02], [0.022, 0.06, 0.16], 0.005);
  s.slab('dark', [0, 0.045, 0.05], [0.16, 0.05, 0.02]);
}

function rear(s: Shop) {
  s.at([0, 0, REAR], [0, Math.PI, 0], () => {
    s.slab('paint', [0, 0.85, 0.025], [0.76, 0.82, 0.07], 0.02);
    for (const y of [0.52, 0.86, 1.18]) for (const x of [-0.33, 0.33]) s.bolt([x, y, 0.06], [0, 0, 1], 0.026, 0.012);
    for (const y of [0.485, 1.215]) for (const x of [-0.2, 0.2]) s.bolt([x, y, 0.06], [0, 0, 1], 0.026, 0.012);
    s.bolt([0, 0.84, 0.06], [0, 0, 1], 0.036, 0.014).handle([-0.25, 0.8, 0.06], [-0.25, 0.92, 0.06], [0, 0, 1], 0.045, 0.013);
    for (const y of [0.56, 1.18]) s.rod('cast', [0.44, y - 0.09, 0.04], [0.44, y + 0.09, 0.04], 0.04, 12).slab('cast', [0.38, y, 0.068], [0.18, 0.09, 0.03], 0.01).slab('cast', [0.5, y, 0.02], [0.12, 0.19, 0.04], 0.012);
    s.at([-0.545, 1.03, 0], [HALF, 0, 0], () => {
      s.turn('cast', [[0.15, 0], [0.147, 0.024], [0.105, 0.03], [0.1, 0.06], [0.085, 0.075], [0.075, 0.07], [0.068, 0.1], [0.04, 0.125], [0, 0.13]], 28);
      for (let i = 0; i < 6; i++) s.bolt([Math.cos(i * 1.047 + 0.52) * 0.126, 0.024, Math.sin(i * 1.047 + 0.52) * 0.126], [0, 1, 0], 0.018, 0.014);
    });
    s.rod('dark', [-0.545, 1.03, 0.1], [-0.545, 1.035, 0.27], 0.015, 8);
    for (const x of [-0.8, 0.8]) s.bolts([x, 0.33, 0.001], [x, 1.33, 0.001], 8, [0, 0, 1], 0.02, 0.006);
    for (const x of [-0.845, 0.845]) s.weld([x, 0.24, 0], [x, TOP, 0], 0.01);
  });
}

function turret(s: Shop) {
  const rings = KV2_TURRET.map(ringOf) as [V3[], V3[], V3[], V3[]], skin = castSkin([rings[2], rings[3]], 1, 1);
  s.turn('cast', [[0.85, -0.004], [0.85, 0.09]], 48);
  s.both(() => {
    flank(s, KV2_TURRET[2]!.pts, 0.235, TOP);
    flank(s, KV2_TURRET[0]!.pts.slice(0, -1), 0.085, 0.235);
    cheek(s);
    s.weld([0.65, 0.09, FRONT], [0.65, TOP, FRONT], 0.016);
    s.slab('cast', [0.585, 0.9, FRONT + 0.03], [0.065, 0.65, 0.075], 0.012);
    for (const y of [0.17, 0.42, 1.36]) s.bolt([0.6, y, FRONT], [0, 0, 1], 0.02, 0.006);
    s.at([0.662, TOP - 0.03, FRONT - 0.07], [0, 0.3, 0], () => {
      s.extrude('turret', 'cast', [[-0.01, -0.15], [0.04, -0.15], [0.045, -0.02], [0.065, 0.005], [0.085, -0.02], [0.085, -0.07], [0.13, -0.07], [0.13, 0.01], [0.1, 0.055], [0.05, 0.065], [-0.01, 0.05]], 0.04, [0, 0, -0.02], [0, 0, 0], 0.005);
    });
    for (const y of [0.445, 0.955]) s.path('paint', [[0.72, y, 0.72], [0.8, y, 0.7], [0.88, y, 0.26], [0.825, y, 0.22]], 0.014, 6, 0.1, 2);
    s.at([0.856, 1.157, 0.13], [0, -0.09, 0], () => { s.slab('dark', [0, 0, 0], [0.014, 0.022, 0.13]); });
    s.lathe('turret', 'cast', [[0.042, -0.01], [0.04, 0.012], [0, 0.018]], [0.856, 0.85, 0.13], [0, HALF - 0.09, 0], 16);
  });
  s.slab('paint', [0, 1.4, 1.17], [0.78, 0.034, 0.36], [0.13, 0, 0], 0.008);
  for (const x of [-0.4, 0.4]) s.slab('paint', [x, 1.37, 1.17], [0.09, 0.034, 0.24], [0.13, 0, x > 0 ? -0.8 : 0.8], 0.006);
  roof(s);
  rear(s);
  for (const k of [1, -1]) stamp(s, 'white', digits('102', 0.32), [k * 0.86, 0.85, -0.75], [k, 0, 0], [0, 0, -k], skin, 0.006);
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    box(s);
    s.add('gun', 'cast', shieldSkin(KV2_SHIELD, 0.335, 0.035, 14, 6, 0.18));
    for (let i = 1; i < KV2_BOX.length; i++) for (const k of [2, 3] as const) {
      const a = KV2_BOX[i - 1]!, b = KV2_BOX[i]!;
      s.weld([a[k]!, a[0], a[1]], [b[k]!, b[0], b[1]], 0.014);
    }
    for (const y of [0.33, 0.06, -0.22, -0.49]) for (const x of [-0.312, 0.318]) s.bolt([x, y, Math.sqrt(0.46 - y * y) - 0.02], [0, y, 0.68], 0.024, 0.024);
    s.bolt([0.03, -0.17, 1.15], [0, 0, 1], 0.02, 0.018).bolt([0.08, -0.21, 1.148], [0, 0, 1], 0.02, 0.018);
    s.lathe('gun', 'dark', [[0.05, 0], [0, 0.001]], [0.2, 0.13, 1.127], [-0.24, 0, 0], 18).lathe('gun', 'cast', [[0.05, -0.01], [0.058, 0.004], [0.05, 0.008]], [0.2, 0.13, 1.122], [-0.24, 0, 0], 18);
    s.rod('steel', [0.2, 0.13, 1.1], [0.2, 0.13, 1.17], 0.013, 8);
    s.lathe('gun', 'cast', [[0.15, 1.08], [0.148, 1.165], [0.135, 1.172]], 32);
  });
  s.lathe('barrel', 'paint', [[0.132, 1.0], [0.13, 1.86], [0.127, 1.865], [0.126, muzzle - 0.17], [0.129, muzzle - 0.165], [0.128, muzzle - 0.01], [0.12, muzzle], [0.08, muzzle], [0.077, muzzle - 0.03]], 36);
  s.lathe('barrel', 'dark', [[0.077, muzzle - 0.02], [0.077, muzzle - 0.5], [0, muzzle - 0.5]], 24);
}

export function buildKV2(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates.filter((p) => !/turret side|^Rear (overhang|bend|deck edge|plate)|^Upper rear|^Lower rear|^(Lower|Middle) nose|^Nose strip/.test(p.name) && !/mantlet_box_\d/.test(p.id)));
  kvHull(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[0.46, 1.66, -2.05, 0.4], [-0.46, 1.66, -2.05, 0.4], [0, def.turret.pivot[1] + def.gun.pivot[1], def.turret.pivot[2] + def.gun.pivot[2] + def.gun.barrelLength, 0.36], [0.4, 1.58, -2.3, -0.4]],
    running: kvGear(),
  };
}
