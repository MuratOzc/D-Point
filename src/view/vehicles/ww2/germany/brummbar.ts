import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { BRUMM, BRUMM_BALL, BRUMM_BOX, BRUMM_SKIRT, brummBoxX, brummCheek, brummFront, brummRoof, brummSide, brummSkirtX } from '../../../../content/ww2/germany/brummbar.ts';
import { PZ4_HULL, pz4Glacis } from '../../../../content/ww2/germany/pz4hull.ts';
import type { VehicleModel } from '../../kit.ts';
import { mg34Barrel, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { Shop } from '../shop.ts';
import { clip } from '../stow.ts';
import { pz4Running, pz4SpareWheel } from './pz4gear.ts';
import { PZ4_FENDER, pz4Bow, pz4EngineDeck, pz4Fenders, pz4RearEnd } from './pz4hull.ts';

const HALF = Math.PI / 2, FENDER = PZ4_FENDER;
const { half: L, front, foot, eave, eaveZ, back, backZ, sill } = BRUMM, { floor: F, wide: W, roof: DECK, ledge, fire } = PZ4_HULL, BOX = BRUMM_BOX;
const FALL = (front - eaveZ) / (eave - F), LEAN = Math.atan(FALL), TILT = 0.2857, SIDE = Math.atan(TILT), REAR = Math.atan((backZ - fire) / (back - sill)), RISE = Math.atan((back - eave) / (brummCheek(eave) - backZ)), SPREAD = 1.73;

function casemate(s: Shop, px: number, py: number) {
  const z = brummFront, onFront = (x: number, y: number, f: () => void) => { s.at([x, y, z(y)], [HALF - LEAN, 0, 0], f); };
  onFront(px, py + 0.106, () => {
    s.turn('cast', [[0.46, -0.01], [0.46, 0.03], [0.442, 0.044], [0.34, 0.048], [0.324, 0.034], [0.322, -0.05]], 40);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + HALF; s.bolt([Math.cos(a) * 0.4, 0.044, Math.sin(a) * 0.4], [0, 1, 0], 0.026, 0.02, 'cast'); }
  });
  const mid = (brummBoxX('left', BOX.top) + brummBoxX('right', BOX.top)) / 2;
  s.at([mid, BOX.top, BOX.topZ - 0.12], () => {
    s.slab('cast', [0, 0.012, 0], [0.28, 0.024, 0.2], 0.006).slab('dark', [0, 0.068, 0], [0.2, 0.09, 0.13]).slab('cast', [0, 0.12, 0], [0.25, 0.018, 0.17], 0.005).slab('lens', [0, 0.068, 0.067], [0.18, 0.07, 0.006]);
    for (const x of [-0.114, 0.114]) s.slab('cast', [x, 0.066, 0], [0.022, 0.1, 0.17], 0.004);
  });
  const low = pz4Glacis(BOX.footZ);
  for (const side of ['left', 'right'] as const) {
    const [xt, xb] = [brummBoxX(side, BOX.top), brummBoxX(side, low)];
    s.weld([xb, low, BOX.footZ], [xt, BOX.top, BOX.topZ], 0.008).weld([brummBoxX(side, F), F, front], [xt, BOX.top, z(BOX.top)], 0.01);
  }
  s.weld([brummBoxX('right', low), low + 0.003, BOX.footZ + 0.003], [brummBoxX('left', low), low + 0.003, BOX.footZ + 0.003], 0.01).weld([brummBoxX('right', BOX.top), BOX.top, z(BOX.top)], [brummBoxX('left', BOX.top), BOX.top, z(BOX.top)], 0.01);
  s.weld([-L, eave, eaveZ + 0.002], [L, eave, eaveZ + 0.002], 0.012).weld([-brummSide(back), back, backZ], [brummSide(back), back, backZ], 0.011).weld([-brummSide(sill), sill, fire - 0.003], [brummSide(sill), sill, fire - 0.003], 0.01);
  s.both(() => {
    const cz = brummCheek, cheek = (y: number, q: number, f: () => void) => { s.at([L + (z(y) - q) / SPREAD, y, q], [-Math.asin(FALL / Math.hypot(SPREAD, FALL, 1)), Math.atan(SPREAD), 0], f); };
    const plug = () => { s.lathe('hull', 'dark', [[0.088, 0], [0.088, 0.004]], 18).lathe('hull', 'cast', [[0.08, 0], [0.08, 0.016], [0.068, 0.024], [0.02, 0.026], [0.018, 0.018], [0, 0.018]], 18); };
    s.weld([L, F, front], [L, eave, eaveZ], 0.012).weld([foot, F, cz(F)], [brummSide(eave), eave, cz(eave)], 0.01).weld([brummSide(eave), eave, cz(eave)], [brummSide(back), back, backZ], 0.012).weld([L, eave, eaveZ], [brummSide(eave), eave, cz(eave)], 0.011).weld([brummSide(back), back, backZ], [brummSide(sill), sill, fire], 0.012).weld([brummSide(sill), sill, fire], [foot, F, fire], 0.011);
    onFront(0.72, 2.24, () => { s.eye([0, 0.01, 0], [HALF, 0, 0], 0.045, 0.014); });
    s.at([brummSide(2.12), 2.12, -0.65], [-SIDE, HALF, 0], plug);
    cheek(1.95, 0.95, plug);
    for (const [y, q] of [[1.42, 0.35], [1.42, -0.6], [1.75, 0.1], [2.3, -0.1]] as const) s.at([brummSide(y), y, q], [-SIDE, HALF, 0], () => { s.slab('cast', [0, 0, 0.012], [0.06, 0.02, 0.028], 0.004); });
    for (const [y, q] of [[1.5, 1.1], [2.22, 0.68]] as const) cheek(y, q, () => { s.slab('cast', [0, 0, 0.012], [0.06, 0.02, 0.028], 0.004); });
  });
  s.at([-0.2, (sill + back) / 2, (fire + backZ) / 2], [-HALF + REAR, 0, 0], () => {
    for (const k of [1, -1]) {
      s.slab('paint', [k * 0.147, 0.012, 0], [0.288, 0.026, 0.48], 0.008);
      for (const q of [0.16, -0.16]) s.slab('cast', [k * 0.29, 0.034, q], [0.12, 0.024, 0.085], 0.006).rod('cast', [k * 0.3, 0.044, q - 0.05], [k * 0.3, 0.044, q + 0.05], 0.022, 7);
    }
    s.turn('cast', [[0.07, 0.024], [0.068, 0.036], [0.02, 0.04], [0, 0.04]], 16, [0.17, 0, 0.02]).handle([-0.06, 0.026, 0.06], [-0.06, 0.026, 0.18], [0, 1, 0], 0.03);
  });
  for (const x of [0.62, -0.72]) s.at([x, 2.38, backZ - ((back - 2.38) * (backZ - fire)) / (back - sill)], [-HALF + REAR, 0, 0], () => { s.eye([0, 0.01, 0], [HALF, 0, 0], 0.045, 0.014); });
  s.at([-1.0, 2.46, backZ - 0.07], () => { s.slab('cast', [0, 0, 0.01], [0.14, 0.05, 0.12], 0.01); }).whip([-1.0, 2.48, backZ - 0.07], 1.5, 0.05);
  s.extrude('hull', 'paint', [[-0.36, 0], [0.72, 0], [0.64, 0.28], [-0.28, 0.28]], 0.24, [0, DECK, fire - 0.24], [0, 0, 0], 0).bolts([-0.24, DECK + 0.28, fire - 0.2], [0.6, DECK + 0.28, fire - 0.2], 5, [0, 1, 0], 0.012);
}

function roof(s: Shop) {
  const onRoof = (x: number, z: number, f: () => void) => { s.at([x, brummRoof(z), z], [RISE, 0, 0], f); };
  s.weld([0, eave + 0.002, brummCheek(eave)], [0, back + 0.002, backZ], 0.008).weld([-brummSide(eave), eave + 0.002, brummCheek(eave)], [brummSide(eave), eave + 0.002, brummCheek(eave)], 0.007);
  s.both(() => { s.bolts([1.06, brummRoof(0.34) + 0.002, 0.34], [1.03, brummRoof(-0.66) + 0.002, -0.66], 8, [0, 1, 0], 0.013).bolts([0.1, brummRoof(-0.7) + 0.002, -0.7], [0.92, brummRoof(-0.7) + 0.002, -0.7], 5, [0, 1, 0], 0.013); });
  onRoof(0.56, -0.38, () => {
    s.turn('cast', [[0.29, -0.01], [0.29, 0.014], [0.27, 0.022]], 28).turn('paint', [[0.265, 0.01], [0.26, 0.034], [0, 0.038]], 26).slab('dark', [0, 0.039, 0], [0.5, 0.004, 0.007]);
    for (const z of [0.28, -0.28]) s.slab('cast', [0, 0.03, z], [0.12, 0.026, 0.1], 0.006).rod('cast', [-0.06, 0.044, z], [0.06, 0.044, z], 0.02, 7);
    for (const z of [0.1, -0.1]) s.handle([-0.05, 0.036, z], [0.05, 0.036, z], [0, 1, 0], 0.028);
  });
  onRoof(0.56, 0.08, () => { for (const k of [1, -1]) s.slab('paint', [k * 0.19, 0.05, 0], [0.48, 0.11, 0.034], [0, k * 0.62, 0], 0.005); });
  for (const [x, z, l] of [[0.4, 0.6, 0.62], [0.68, 0.42, 0.82]] as const) onRoof(x, z, () => {
    s.slab('cast', [0, 0.022, 0], [0.06, 0.05, l], [0, 0.95, 0], 0.008);
    s.at([0, 0.047, 0], [0, 0.95, 0], () => { s.bolts([0, 0, -l * 0.44], [0, 0, l * 0.44], 6, [0, 1, 0], 0.012); });
  });
  onRoof(0.58, 0.54, () => { s.slab('paint', [0, 0.012, 0], [0.2, 0.024, 0.66], [0, 0.95, 0], 0.005); });
  s.at([0.68, eave, 0.67], [0, 0.95, 0], () => { s.slab('cast', [0, 0.075, 0], [0.16, 0.13, 0.17], 0.015).slab('lens', [0.05, 0.09, 0.087], [0.05, 0.05, 0.006], [0, 0, 0]); });
  onRoof(-0.52, -0.3, () => {
    for (const z of [-0.18, 0.18]) s.slab('paint', [0, 0.014, z], [0.74, 0.03, 0.35], 0.01);
    for (const x of [-0.24, 0.24]) for (const z of [-0.37, 0.37]) s.slab('cast', [x, 0.03, z * 0.92], [0.08, 0.024, 0.13], 0.006).rod('cast', [x - 0.045, 0.036, z], [x + 0.045, 0.036, z], 0.021, 7);
    s.handle([-0.06, 0.028, -0.06], [0.06, 0.028, -0.06], [0, 1, 0], 0.03).slab('paint', [0.05, 0.04, 0.06], [0.26, 0.024, 0.03]);
  });
  onRoof(-0.2, 0.32, () => { s.turn('cast', [[0.15, -0.01], [0.15, 0.03], [0.14, 0.05], [0, 0.055]], 22); });
  const y = 2.54;
  s.rod('dark', [-0.5, brummRoof(0.12), 0.12], [-0.5, y - 0.03, 0.12], 0.02, 7).slab('dark', [-0.5, y, 0.05], [0.055, 0.075, 0.3], 0.01).slab('dark', [-0.5, y - 0.017, -0.19], [0.04, 0.09, 0.2], [0.12, 0, 0], 0.015).turn('dark', [[0.07, -0.05], [0.07, 0.03], [0, 0.035]], 12, [-0.42, y, 0.08]);
  mg34Barrel(s, [-0.5, y, 0.18], [0, 0, 1], 0.22);
}

function engineDeck(s: Shop) {
  const wheel = pz4SpareWheel(), y = 1.71, z = -2.59;
  pz4EngineDeck(s);
  s.weld([-W, DECK + 0.004, fire - 0.004], [W, DECK + 0.004, fire - 0.004], 0.009);
  for (const x of [-1.03, -0.5, 0.5, 1.03]) s.at([x, y, z], [0, -HALF, 0], () => { for (const [m, g] of wheel) s.add('hull', m, g); });
  s.path('paint', [[-1.03, y, z], [-0.5, y, z], [0.5, y, z], [1.03, y, z]], 0.028, 7);
  for (const x of [-0.765, 0.765]) s.path('paint', [[x, 1.44, -2.46], [x, 1.52, -2.57], [x, y, z]], 0.026, 7);
}

function stowage(s: Shop) {
  const f = FENDER + 0.03;
  s.at([1.34, FENDER + 0.002, -1.72], () => {
    s.slab('wood', [0, 0.17, 0], [0.18, 0.34, 1.24], 0.01);
    for (const z of [-0.45, 0.45]) s.slab('paint', [0.0, 0.17, z], [0.195, 0.355, 0.03], 0.003);
  });
  s.tool('jack', [-1.34, f - 0.02, -2.0]).tool('shovel', [-1.35, f, -1.45]).tool('bar', [-1.42, f, 1.5]).tool('axe', [-1.15, f, 1.9], [0, HALF, 0]);
  s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], [1.36, f + 0.05, 1.6], 10);
  clip(s, [1.36, FENDER + 0.002, 1.6], [0, 0, 0], 0.1);
}

function skirts(s: Shop) {
  const x = (y: number, d = 0) => brummSkirtX(y) + d, high = BRUMM_SKIRT.slice(1, 5), low = [BRUMM_SKIRT[5], BRUMM_SKIRT[6], BRUMM_SKIRT[7], BRUMM_SKIRT[0]], cuts = [2.42, 1.255, 0.27, -0.71, -1.69, -2.66];
  const along = (edge: [number, number][], z: number) => { for (let i = 0; i + 1 < edge.length; i++) { const [a, b] = [edge[i], edge[i + 1]]; if ((z - a[0]) * (z - b[0]) <= 1e-9) return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); } return edge[0][1]; };
  s.both((k) => {
    s.path('paint', [[1.56, 1.54, 2.3], [1.59, 1.7, 1.42], [1.592, 1.72, 0.8], [1.592, 1.72, -1.4], [1.58, 1.53, -2.55]], 0.02, 6, 0.1, 2);
    for (const z of [0.36, -0.86]) s.rod('paint', [brummSide(1.8), 1.8, z], [1.59, 1.72, z], 0.017, 5).rod('paint', [brummSide(1.45), 1.45, z], [1.57, 1.69, z], 0.012, 4).block('paint', [brummSide(1.8) + 0.004, 1.79, z], [0.02, 0.12, 0.1], 'XYyZz');
    s.rod('paint', [1.05, 1.62, 1.12], [1.585, 1.68, 1.5], 0.017, 5).rod('paint', [1.12, 1.4, 1.12], [1.57, 1.64, 1.5], 0.012, 4).rod('paint', [W, 1.6, -2.1], [1.585, 1.61, -2.1], 0.016, 5);
    for (const z of [2.0, 0.9, -0.2, -1.2, -2.2]) s.slab('paint', [1.5, FENDER - 0.02, z], [0.16, 0.012, 0.045]).slab('paint', [x(FENDER, -0.018), FENDER + 0.015, z], [0.012, 0.09, 0.045]);
    cuts.slice(1).forEach((z1, i) => {
      const z0 = cuts[i] - 0.006, z = z1 + 0.006, out = i % 2 ? 0.01 : 0, bend = [0.012, -0.008, 0.016, 0.004, -0.012][(i + (k < 0 ? 2 : 0)) % 5];
      const pts: [number, number][] = [[z0, along(low, z0)], [z, along(low, z)], [z, along(high, z)], [z0, along(high, z0)]];
      s.leaf('paint', pts.map(([q, y]): V3 => [x(y, out + bend * (1.75 - y)), y, q]), 0.007);
      for (const t of [0.22, 0.78]) {
        const q = z0 + (z - z0) * t, y = along(high, q);
        s.leaf('paint', [[x(y, out + 0.004), y - 0.08, q + 0.06], [x(y, out + 0.004), y - 0.08, q - 0.06], [x(y, out + 0.004), y + 0.05, q - 0.012], [x(y, out + 0.004), y + 0.05, q + 0.012]], 0.012, 0.012);
        for (const d of [-0.035, 0.035]) s.stud([x(y, out + 0.004), y - 0.055, q + d], [1, 0, 0], 0.011, 0.008);
        s.stud([x(FENDER + 0.04, out + 0.004), FENDER + 0.04, q], [1, 0, 0], 0.012, 0.008);
      }
    });
  });
  const c = crossBars(0.3);
  for (const k of [1, -1]) {
    const n: V3 = [k, TILT, 0], u: V3 = [0, 0, -k], y = 2.17;
    stamp(s, 'white', c.white, [k * brummSide(y), y, -0.24], n, u, undefined, 0.012);
    stamp(s, 'black', c.black, [k * brummSide(y), y, -0.24], n, u, undefined, 0.012);
    stamp(s, 'white', digits('15', 0.26), [k * brummSide(y), y, 0.12], n, u, undefined, 0.012);
  }
}

function howitzer(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    const r = BRUMM_BALL;
    s.lathe('gun', 'cast', Array.from({ length: 14 }, (_, i) => { const a = (114 - i * 6.8) * (Math.PI / 180); return [Math.sin(a) * r, Math.cos(a) * r]; }), 36);
    s.lathe('gun', 'cast', [[0.185, 0.3], [0.18, 0.345], [0.162, 0.365], [0.16, 0.38]], 30);
    s.lathe('gun', 'dark', [[0.02, 0.352], [0, 0.352]], [0.17, 0.1, -0.02], [0, 0.2, 0], 9);
  });
  s.lathe('barrel', 'paint', [[0.158, 0.36], [0.158, 0.8], [0.162, 0.805], [0.162, 0.83], [0.15, 0.845], [0.125, 0.85], [0.122, 0.89], [0.108, 0.93], [0.1, muzzle - 0.05], [0.112, muzzle - 0.045], [0.112, muzzle - 0.006], [0.106, muzzle], [0.075, muzzle]], 30);
  s.lathe('barrel', 'dark', [[0.075, muzzle - 0.001], [0.073, muzzle - 0.5], [0, muzzle - 0.5]], 20);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.into('barrel', () => { s.stud([Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.6], [Math.cos(a), Math.sin(a), 0], 0.014, 0.01); }); }
}

export function buildBrummbar(def: GroundDef): VehicleModel {
  const s = new Shop(), muzzle = def.gun.barrelLength, [px, py, pz] = def.turret.pivot;
  s.plates(def.plates, paste);
  pz4Bow(s);
  casemate(s, px, py);
  roof(s);
  pz4Fenders(s);
  engineDeck(s);
  stowage(s);
  skirts(s);
  pz4RearEnd(s, { pipes: true });
  howitzer(s, muzzle);
  return {
    groups: s.build(), running: pz4Running(),
    stains: [[0.03, 1.07, -3.02, 0.42], [px, py, pz + muzzle, 0.34], [0.3, 1.7, -1.6, -0.3]],
  };
}
