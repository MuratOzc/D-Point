import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { T34H, t34HalfW } from '../../../../content/ww2/ussr/t34.ts';
import { T34_CUPOLA, T34_NOSE_Z, T34_SHIELD, T34_TURRET, t34Glacis } from '../../../../content/ww2/ussr/t34_85.ts';
import type { VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { spareLink, type LinkOptions } from '../running.ts';
import { castSkin, lidSkin, shieldSkin, Shop, smoothRing } from '../shop.ts';
import { t34Cupola, t34Drum, t34Engine, t34Fender, t34Rear, mk4 } from './t34.ts';
import { t34Running } from './t34gear.ts';

const GLACIS = Math.PI / 6, LEAN = 0.6981, HALF = Math.PI / 2;
const { floor, deck, nose, tub, wide } = T34H, DECK = t34HalfW(deck);
const SPARE: LinkOptions = { w: 0.5, pitch: 0.172, t: 0.03, horns: [], hornH: 0, bars: 'waffle', spare: true };
const onGlacis = (x: number, y: number): V3 => [x, y, t34Glacis(y)];

function bow(s: Shop) {
  s.at(onGlacis(0.4, 1.345), [GLACIS, 0, 0], () => {
    const lid = (w: number, d: number, y: number): V3[] => smoothRing([[-w, y, -d], [-w, y, d * 0.72], [-w * 0.72, y, d], [w * 0.72, y, d], [w, y, d * 0.72], [w, y, -d]], 4, [0, 5]);
    s.add('hull', 'cast', castSkin([lid(0.3, 0.345, 0), lid(0.3, 0.345, 0.034), lid(0.285, 0.33, 0.05), lid(0.02, 0.02, 0.056)], 1, 1).toNonIndexed());
    for (const x of [-0.125, 0.125]) s.add('hull', 'cast', castSkin([1, 0.96, 0.78, 0.02].map((k, i) => smoothRing([[x - 0.112 * k, 0.03 + i * 0.026, -0.1 - 0.13 * k], [x - 0.112 * k, 0.03 + i * 0.02, -0.1 + 0.12 * k], [x + 0.112 * k, 0.03 + i * 0.02, -0.1 + 0.12 * k], [x + 0.112 * k, 0.03 + i * 0.026, -0.1 - 0.13 * k]], 4)), 1, 2));
    s.slab('paint', [0, 0.02, -0.375], [0.6, 0.04, 0.045], 0.01);
  });
  s.at(onGlacis(-0.46, 1.285), [GLACIS, 0, 0], () => {
    const ring = (w: number, d: number, y: number, z = 0): V3[] => Array.from({ length: 18 }, (_, i): V3 => { const a = (-i / 9) * Math.PI; return [Math.cos(a) * w, y, Math.sin(a) * d + z]; });
    s.add('hull', 'cast', castSkin([ring(0.27, 0.29, 0), ring(0.245, 0.265, 0.05), ring(0.215, 0.23, 0.13, 0.02), ring(0.175, 0.18, 0.185, 0.05), ring(0.01, 0.01, 0.2, 0.06)], 1, 2));
  });
  s.lathe('hull', 'cast', [[0.17, -0.12], [0.165, 0], [0.135, 0.06], [0.085, 0.1], [0.075, 0.13], [0.07, 0.24], [0.05, 0.245]], [-0.46, 1.34, 2.17], 22).lathe('hull', 'dark', [[0.05, 0.24], [0, 0.24]], [-0.46, 1.34, 2.17], 12);
  s.rod('dark', [-0.46, 1.34, 2.36], [-0.46, 1.34, 2.56], 0.018, 8).rod('dark', [-0.46, 1.34, 2.5], [-0.46, 1.34, 2.6], 0.026, 8, 0.02);
  s.at(onGlacis(0, 0.93), [GLACIS, 0, 0], () => {
    for (let i = 0; i < 4; i++) s.at([(i - 1.5) * 0.176, 0.035, 0], [0, HALF, 0], () => { spareLink(s, i % 2 ? { ...SPARE, w: 0.42, horns: [0], hornH: 0.1, hornW: 0.07 } : { ...SPARE, w: 0.42 }); });
    s.slab('paint', [0, 0.02, -0.235], [0.76, 0.034, 0.04], 0.008);
  });
  s.rod('cast', [-tub, nose - 0.004, T34_NOSE_Z - 0.008], [tub, nose - 0.004, T34_NOSE_Z - 0.008], 0.022, 9);
  s.both(() => {
    s.at(onGlacis(0.6, 0.97), [GLACIS, 0, 0], () => {
      s.slab('steel', [0, 0.02, 0.06], [0.17, 0.04, 0.2], 0.015).slab('steel', [0, 0.07, 0.06], [0.06, 0.14, 0.13], 0.02).path('steel', [[0, 0.12, 0.05], [0, 0.17, -0.01], [0, 0.14, -0.09], [0, 0.09, -0.1]], 0.028, 8, 0.4);
      s.bolt([0.14, 0, 0.28], [0, 1, 0], 0.028, 0.03);
    });
    s.weld([wide, floor + 0.01, t34Glacis(floor)], [DECK, deck, t34Glacis(deck)], 0.012).weld([DECK, deck, t34Glacis(deck)], [DECK, deck, -0.6], 0.01);
  });
  s.weld([-DECK, deck, t34Glacis(deck)], [DECK, deck, t34Glacis(deck)], 0.011);
}

function sides(s: Shop) {
  s.both((k) => {
    t34Fender(s);
    s.at([(wide + DECK) / 2, (floor + deck) / 2, 0], [0, 0, LEAN - HALF], () => {
      s.at([0, 0, 0], [0, 0, HALF], () => {
        for (const z of [0.72, 0.1]) s.path('paint', [[0.13, 0, z + 0.27], [0.13, 0.06, z + 0.25], [0.13, 0.06, z - 0.25], [0.13, 0, z - 0.27]], 0.013, 6, 0.1, 3);
      });
    });
    if (k > 0) {
      s.crate([1.4, floor + 0.01, 0.75], [0.2, 0.19, 0.62]);
      s.at([1.36, floor + 0.03, -0.75], [0, 0, 0], () => { s.tool('shovel', [0, 0.012, 0]).tool('bar', [0.09, 0.012, 0.1]); });
    } else {
      s.slab('paint', [1.41, floor + 0.075, -1.35], [0.17, 0.13, 1.35], 0.012).slab('paint', [1.41, floor + 0.146, -1.35], [0.19, 0.016, 1.38], 0.005);
      for (let i = 0; i < 2; i++) s.at([1.36, floor + 0.034, 0.5 - i * 0.19], () => { spareLink(s, { ...SPARE, w: 0.26 }); });
    }
  });
  t34Drum(s, 1, -1.9);
  for (const z of [-0.89, -1.92]) t34Drum(s, -1, z);
  s.lamp([1.14, 1.5, 1.84], 0.095).slab('paint', [1.12, 1.36, 1.8], [0.036, 0.17, 0.08], [0, 0, 0.25], 0.008);
  s.lathe('hull', 'dark', [[0, -0.1], [0.035, -0.08], [0.03, 0.02], [0.055, 0.1], [0.048, 0.1]], [1.24, 1.3, 1.8]).slab('paint', [1.17, 1.29, 1.78], [0.1, 0.036, 0.06], 0.008);
  s.cable([[1.42, floor + 0.02, 2.75], [1.36, floor + 0.03, 2.3], [1.4, floor + 0.02, 1.5], [1.37, floor + 0.02, 1.2]], 0.014);
}

function shell(): { body: ReturnType<typeof castSkin>; roof: V3[] } {
  const rings = T34_TURRET.map(ringOf), n = rings[0]!.length, [r3, r4] = [rings[3]!, rings[4]!];
  const mix = (a: V3[], b: V3[], t: number) => a.map((p, i): V3 => [p[0] + (b[i]![0] - p[0]) * t, p[1] + (b[i]![1] - p[1]) * t, p[2] + (b[i]![2] - p[2]) * t]);
  const C: V3[] = r4.map(() => [0, 0.965, -0.2]);
  const rows = [rings[0]!, mix(rings[0]!, rings[1]!, 0.8), mix(rings[1]!, rings[2]!, 0.12), mix(rings[1]!, rings[2]!, 0.8), mix(rings[2]!, r3, 0.06), mix(rings[2]!, r3, 0.4), r3, mix(r3, r4, 0.85), mix(mix(r3, r4, 1.02), C, 0.012), mix(r4, C, 0.05)].map((r) => smoothRing(r, 5, [0, 1, n - 1, n - 2]));
  return { body: castSkin(rows, 1, 2), roof: rows.at(-1)! };
}

function turret(s: Shop) {
  const { body, roof } = shell();
  s.add('turret', 'cast', body).add('turret', 'paint', lidSkin(roof, 0.965 - roof.reduce((a, p) => a + p[1] / roof.length, 0)));
  s.turn('steel', [[1, -0.004], [1, 0.026], [0.9, 0.026]], 40);
  s.at([0, 0.855, 0.83], [0.32, 0, 0], () => {
    s.slab('paint', [0, 0.008, 0], [0.9, 0.034, 0.17], 0.008).bolts([-0.41, 0.025, -0.06], [0.41, 0.025, -0.06], 9, [0, 1, 0], 0.013, 0.012);
  });
  s.at(T34_CUPOLA, () => { t34Cupola(s, [0.15, 0.185, 0.212]); });
  s.at([-0.37, 0.948, -0.2], [-0.02, 0, 0.02], () => {
    s.turn('paint', [[0.31, -0.03], [0.31, 0.022], [0.3, 0.034], [0, 0.04]], 30);
    s.rod('paint', [-0.16, 0.034, 0.3], [0.16, 0.034, 0.3], 0.022, 8).handle([-0.06, 0.036, -0.18], [0.06, 0.036, -0.18], [0, 1, 0], 0.03);
    s.turn('dark', [[0.03, 0.038], [0.03, 0.048], [0, 0.05]], 10, [0.1, 0, 0.02]);
  });
  mk4(s, [-0.44, 0.93, 0.36]);
  mk4(s, [0.38, 0.945, 0.18]);
  for (const [x, z, r] of [[-0.27, -0.78, 0.235], [0.17, -1, 0.2]] as const) {
    s.turn('cast', [[r, -0.04], [r, 0.03], [r * 0.93, 0.07], [r * 0.7, 0.115], [r * 0.38, 0.14], [0, 0.148]], 26, [x, 0.915, z]);
    for (const a of [0, 2.1, 4.2]) s.at([x, 0.945, z], [0, a, 0], () => { s.slab('dark', [0, 0, r - 0.006], [r * 0.9, 0.034, 0.03], 0.005); });
  }
  s.both(() => {
    for (const [p, lean, yaw] of [[[0.66, 0.8, 0.54], 0.35, -0.5], [[0.745, 0.85, -0.76], 0.3, 0.35]] as const) s.at([p[0], p[1], p[2]], [0, yaw, lean], () => {
      s.extrude('turret', 'cast', [[-0.02, -0.08], [0.03, -0.075], [0.075, 0.055], [0.05, 0.075], [-0.02, 0.05]], 0.03, [0, 0, -0.015], [0, 0, 0], 0.006);
    });
    s.path('paint', [[0.86, 0.68, 0.02], [0.93, 0.7, 0.01], [0.945, 0.7, -0.46], [0.875, 0.68, -0.47]], 0.013, 6, 0.06, 3);
    s.path('paint', [[0.7, 0.56, -1.1], [0.77, 0.56, -1.13], [0.68, 0.56, -1.33], [0.6, 0.56, -1.27]], 0.013, 6, 0.06, 3);
    s.at([0.84, 0.42, 0.42], [0, 0.62, -1.25], () => { s.turn('cast', [[0.062, -0.03], [0.056, 0.02], [0.035, 0.036], [0, 0.038]], 14); });
    s.at([0.81, 0.6, 0.42], [0, 0.62, -1.25], () => { s.slab('cast', [0, 0, 0], [0.05, 0.04, 0.18], 0.012).slab('dark', [0, 0.021, 0], [0.016, 0.004, 0.13]); });
  });
  s.path('paint', [[0.3, 0.56, -1.25], [0.3, 0.56, -1.33], [-0.3, 0.56, -1.33], [-0.3, 0.56, -1.25]], 0.013, 6, 0.05, 3);
  s.whip([0.62, 0.92, 0.0], 1.5, 0.1);
  for (const k of [1, -1]) stamp(s, 'white', digits('214', 0.32), [k * 1, 0.45, -0.2], [k, 0.3, 0], [0, 0, -k], body);
}

function gun(s: Shop, muzzle: number) {
  const { r, half } = T34_SHIELD, face = Array.from({ length: 9 }, (_, i): [number, number] => { const a = ((-34 + i * 11.4) * Math.PI) / 180; return [Math.sin(a) * r, Math.cos(a) * r]; });
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(face, half, 0.012, 16, 9, 0.28));
    const ring = (w: number, up: number, low: number, z: number): V3[] => Array.from({ length: 24 }, (_, i): V3 => { const a = (i / 12) * Math.PI, y = Math.sin(a); return [Math.cos(a) * w, y * (y > 0 ? up : low), z]; });
    s.add('gun', 'cast', castSkin([ring(0.27, 0.24, 0.27, 0.4), ring(0.235, 0.22, 0.24, 0.5), ring(0.205, 0.2, 0.21, 0.59), ring(0.182, 0.182, 0.185, 0.68), ring(0.165, 0.165, 0.165, 0.735), ring(0.13, 0.13, 0.13, 0.748)], 1, 2));
    for (const [x, y] of [[-0.265, 0.17], [0.265, 0.17], [-0.25, -0.17], [0.25, -0.17]] as const) s.bolt([x, y, Math.sqrt(r * r - y * y) - 0.012], [0, y, 0.5], 0.034, 0.045);
    s.lathe('gun', 'cast', [[0.055, 0.44], [0.052, 0.53], [0.04, 0.534]], [0.34, 0.06, 0], 14).lathe('gun', 'dark', [[0.041, 0.53], [0, 0.53]], [0.34, 0.06, 0], 12);
    s.lathe('gun', 'cast', [[0.055, 0.44], [0.05, 0.545], [0.03, 0.548]], [-0.32, 0.06, 0], 14).rod('dark', [-0.32, 0.06, 0.5], [-0.32, 0.06, 0.64], 0.015, 7);
  });
  s.lathe('barrel', 'paint', [[0.12, 0.6], [0.112, 0.9], [0.104, 1.4], [0.092, 2.1], [0.074, muzzle - 0.24], [0.074, muzzle - 0.01], [0.07, muzzle], [0.0425, muzzle]], 26);
  s.lathe('barrel', 'dark', [[0.0425, muzzle], [0.0425, muzzle - 0.35], [0, muzzle - 0.35]], 16);
}

export function buildT34(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  bow(s);
  sides(s);
  t34Engine(s, -0.62);
  t34Rear(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[0.51, 1.08, -2.75, 0.5], [-0.51, 1.08, -2.75, 0.5], [0, 1.96, 5.05, 0.3], [0.2, 1.7, -1.7, -0.35]],
    running: t34Running(),
  };
}
