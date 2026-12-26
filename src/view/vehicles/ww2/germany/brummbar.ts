import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { BRUMM, BRUMM_BALL, BRUMM_SKIRT, brummCheek, brummFront, brummRoof, brummSide, brummSkirtX } from '../../../../content/ww2/germany/brummbar.ts';
import { PZ4_ENGINE, pz4Rear } from '../../../../content/ww2/germany/pz4.ts';
import type { VehicleModel } from '../../kit.ts';
import { linkRack, mg34Barrel, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { PZ4_FENDER, PZ4_SPARE, pz4EngineHatch, pz4Fenders, pz4GlacisHatches, pz4LateRunning, pz4RearEnd, pz4TowHook } from './pz4.ts';
import { spareLink, twinWheel } from '../running.ts';
import { Shop } from '../shop.ts';
import { clip, rolled, ropeCoil } from '../stow.ts';

const HALF = Math.PI / 2, FENDER = PZ4_FENDER;
const { half: L, front, foot, eave, eaveZ, back, backZ, sill, boxL, boxR, boxTop, boxZ } = BRUMM, { wide: W, roof: DECK, ledge, tail, fire } = PZ4_ENGINE;
const LEAN = Math.atan((front - eaveZ) / (eave - 1.17)), SIDE = Math.atan(0.325), REAR = Math.atan((backZ - fire) / (back - sill)), RISE = Math.atan((back - eave) / (brummCheek(eave) - backZ));

function bow(s: Shop) {
  s.at([0, 1.045, 2.19], [0.271, 0, 0], () => {
    pz4GlacisHatches(s);
    linkRack(s, [-0.2, 0.03, 0.12], [0, HALF, 0], 9, 0.124, () => { spareLink(s, PZ4_SPARE); });
    s.bolts([-0.8, 0.002, 0.41], [0.8, 0.002, 0.41], 7, [0, 1, 0], 0.013);
  });
  s.weld([-L, 0.92, 2.644], [L, 0.92, 2.644], 0.013).weld([-L, 1.172, front + 0.004], [boxR, 1.172, front + 0.004], 0.011);
  s.both(() => { pz4TowHook(s); s.weld([0.902, 0.42, 2.2], [0.902, 0.6, 2.56], 0.01).weld([0.902, 0.6, 2.56], [0.902, 0.92, 2.64], 0.01); });
}

function casemate(s: Shop, px: number, py: number) {
  const z = brummFront, onFront = (x: number, y: number, f: () => void) => { s.at([x, y, z(y)], [HALF - LEAN, 0, 0], f); };
  onFront(px, py + 0.03, () => {
    s.turn('cast', [[0.46, -0.01], [0.46, 0.028], [0.44, 0.042], [0.34, 0.046], [0.32, 0.03]], 40);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; s.bolt([Math.cos(a) * 0.405, 0.042, Math.sin(a) * 0.405], [0, 1, 0], 0.024, 0.016, 'cast'); }
  });
  const mid = (boxL + boxR) / 2, lean = Math.atan((front - boxZ) / (boxTop - 1.17)), boxAt = (y: number) => boxZ + (boxTop - y) * Math.tan(lean);
  s.at([mid, 1.42, boxAt(1.42)], [-lean, 0, 0], () => {
    s.slab('cast', [0, 0, 0.035], [0.4, 0.17, 0.08], 0.022).slab('dark', [0, -0.012, 0.074], [0.3, 0.06, 0.012]).slab('lens', [0, -0.012, 0.08], [0.2, 0.02, 0.006]);
    for (const x of [-0.16, 0.16]) s.rod('cast', [x - 0.03, 0.095, 0.03], [x + 0.03, 0.095, 0.03], 0.02, 8);
    s.bolts([-0.2, -0.15, 0.002], [0.2, -0.15, 0.002], 4, [0, 0, 1], 0.016);
  });
  s.at([mid, boxTop, (boxZ + z(boxTop)) / 2 + 0.02], () => { s.slab('cast', [0, 0.045, 0], [0.24, 0.09, 0.14], 0.02).slab('lens', [0, 0.05, 0.072], [0.17, 0.04, 0.006]).slab('paint', [0, 0.1, 0.02], [0.27, 0.01, 0.17], [0.1, 0, 0]); });
  s.weld([boxR, boxTop, boxZ], [boxL, boxTop, boxZ], 0.009).weld([boxL, 1.18, front], [boxL, boxTop, boxZ], 0.01).weld([boxR, 1.18, front], [boxR, boxTop, boxZ], 0.01).weld([boxR, boxTop, z(boxTop)], [boxL, boxTop, z(boxTop)], 0.01).weld([boxL, 1.172, front], [boxL, boxTop, z(boxTop)], 0.01).weld([boxR, 1.172, front], [boxR, boxTop, z(boxTop)], 0.01);

  s.weld([-L, eave, eaveZ + 0.002], [L, eave, eaveZ + 0.002], 0.012).weld([-brummSide(back), back, backZ], [brummSide(back), back, backZ], 0.011).weld([-brummSide(sill), sill, fire - 0.003], [brummSide(sill), sill, fire - 0.003], 0.01).weld([-W, DECK + 0.004, fire - 0.004], [W, DECK + 0.004, fire - 0.004], 0.009);
  s.both((k) => {
    const cz = brummCheek;
    s.weld([L, 1.18, front], [L, eave, eaveZ], 0.015).weld([foot, 1.18, cz(1.18)], [brummSide(eave), eave, cz(eave)], 0.014).weld([brummSide(eave), eave, cz(eave)], [brummSide(back), back, backZ], 0.012).weld([L, eave, eaveZ], [brummSide(eave), eave, cz(eave)], 0.011).weld([brummSide(back), back, backZ], [brummSide(sill), sill, fire], 0.012).weld([brummSide(sill), sill, fire], [foot, 1.2, fire], 0.011);
    onFront(L - 0.045, 1.88, () => { s.slab('paint', [0, 0.02, 0], [0.09, 0.05, 0.36], 0.012); });
    for (const y of [1.36, 2.22]) onFront(L - 0.02, y, () => { s.slab('paint', [0, 0.015, 0], [0.06, 0.04, 0.24], 0.012); });
    onFront(0.72, 2.24, () => { s.eye([0, 0.01, 0], [HALF, 0, 0], 0.045, 0.014); });
    s.at([brummSide(1.98), 1.98, 0], [0, 0, -HALF + SIDE], () => {
      s.turn('cast', [[0.075, 0], [0.072, 0.02], [0.045, 0.045], [0, 0.05]], 16, [0, 0, -0.52]).eye([-0.36, 0.0, -0.45], [0, 0, 0], 0.04, 0.012).eye([-0.28, 0, 0.35], [0, 0, 0], 0.04, 0.012);
      s.bolts([-0.33, 0.002, 0.3], [-0.45, 0.002, -0.62], 6, [0, 1, 0], 0.013);
    });
    const u: V3 = [1.17, 1.84, z(1.84) - 1.741 * 0.27];
    s.at(u, [0, 1.05, 0], () => { s.at([0, 0, 0], [HALF - 0.42, 0, 0], () => { s.turn('cast', [[0.07, 0], [0.066, 0.018], [0.04, 0.04], [0, 0.045]], 14); }); });
    if (k > 0) s.at([1.24, FENDER + 0.02, 1.36], [0, 0.6, 0], () => { s.turn('paint', [[0.09, 0], [0.09, 0.27], [0.1, 0.275], [0.1, 0.3], [0, 0.31]], 16); });
    s.at([0.46, 1.86, fire - 0.002], () => { s.slab('paint', [0.12, 0, -0.02], [0.3, 0.2, 0.04], 0.01); });
    s.at([0.2, (sill + back) / 2, (fire + backZ) / 2], [-HALF + REAR, 0, 0], () => {
      s.slab('paint', [0, 0.014, 0], [0.38, 0.03, 0.4], 0.012).turn('cast', [[0.045, 0.02], [0.04, 0.04], [0, 0.046]], 12, [0.02, 0, 0.02]).handle([-0.12, 0.03, -0.08], [-0.12, 0.03, 0.08], [0, 1, 0], 0.03);
      for (const q of [-0.13, 0.13]) s.slab('cast', [0.2, 0.03, q], [0.12, 0.024, 0.07], 0.006).rod('cast', [0.2, 0.042, q - 0.045], [0.2, 0.042, q + 0.045], 0.02, 7);
    });
    s.whip([k > 0 ? 0.92 : 0.86, back - 0.02, backZ + 0.05], k > 0 ? 1.5 : 1.7, 0.05);
  });
}

function roof(s: Shop) {
  const onRoof = (x: number, z: number, f: () => void) => { s.at([x, brummRoof(z), z], [RISE, 0, 0], f); };
  s.weld([0, eave + 0.002, brummCheek(eave)], [0, back + 0.002, backZ], 0.008).weld([-brummSide(eave), eave + 0.002, brummCheek(eave)], [brummSide(eave), eave + 0.002, brummCheek(eave)], 0.007);
  s.both(() => {
    s.bolts([0.97, brummRoof(0.45) + 0.002, 0.45], [0.95, brummRoof(-0.66) + 0.002, -0.66], 8, [0, 1, 0], 0.013).bolts([0.08, brummRoof(0.47) + 0.002, 0.47], [0.86, brummRoof(0.47) + 0.002, 0.47], 6, [0, 1, 0], 0.013);
    s.bolts([0.1, brummRoof(-0.7) + 0.002, -0.7], [0.86, brummRoof(-0.7) + 0.002, -0.7], 5, [0, 1, 0], 0.013);
  });
  onRoof(0.56, -0.38, () => {
    s.turn('cast', [[0.29, -0.01], [0.29, 0.014], [0.27, 0.022]], 28).turn('paint', [[0.265, 0.01], [0.26, 0.034], [0, 0.038]], 26).slab('dark', [0, 0.039, 0], [0.5, 0.004, 0.007]);
    for (const z of [0.28, -0.28]) s.slab('cast', [0, 0.03, z], [0.12, 0.026, 0.1], 0.006).rod('cast', [-0.06, 0.044, z], [0.06, 0.044, z], 0.02, 7);
    for (const z of [0.1, -0.1]) s.handle([-0.05, 0.036, z], [0.05, 0.036, z], [0, 1, 0], 0.028);
  });
  onRoof(0.56, 0.17, () => { for (const k of [1, -1]) s.slab('paint', [k * 0.16, 0.025, -0.05], [0.4, 0.05, 0.022], [0, k * 0.7, 0], 0.004); });
  onRoof(0.5, 0.42, () => {
    s.slab('paint', [0, 0.01, 0], [0.34, 0.022, 0.42], [0, -0.62, 0], 0.006);
    for (const d of [-0.15, 0.15]) s.slab('paint', [Math.cos(0.62) * d, 0.028, Math.sin(0.62) * d], [0.04, 0.034, 0.5], [0, -0.62, 0], 0.006);
    s.slab('cast', [0, 0.1, 0.02], [0.13, 0.17, 0.11], 0.02).slab('lens', [0, 0.125, 0.078], [0.085, 0.06, 0.008]);
  });
  onRoof(-0.52, -0.3, () => {
    for (const z of [-0.18, 0.18]) s.slab('paint', [0, 0.014, z], [0.7, 0.03, 0.35], 0.012);
    for (const x of [-0.24, 0.24]) for (const z of [-0.37, 0.37]) s.slab('cast', [x, 0.03, z * 0.92], [0.08, 0.024, 0.13], 0.006).rod('cast', [x - 0.045, 0.036, z], [x + 0.045, 0.036, z], 0.021, 7);
    s.handle([-0.06, 0.028, -0.06], [0.06, 0.028, -0.06], [0, 1, 0], 0.03).slab('paint', [0.05, 0.04, 0.06], [0.26, 0.024, 0.03]);
  });
  onRoof(-0.24, 0.3, () => { s.turn('cast', [[0.15, -0.01], [0.15, 0.014], [0.125, 0.03], [0.1, 0.055], [0, 0.06]], 22); });
  s.at([-0.5, brummRoof(0.2), 0.2], () => {
    s.leaf('paint', [[-0.26, 0, 0.04], [0.24, 0, 0.04], [0.24, 0.34, -0.05], [-0.26, 0.34, -0.05]], 0.01).leaf('paint', [[-0.26, 0, 0.04], [-0.26, 0.34, -0.05], [-0.34, 0.3, -0.16], [-0.34, 0, -0.08]], 0.01).leaf('paint', [[0.24, 0, 0.04], [0.32, 0, -0.08], [0.32, 0.3, -0.16], [0.24, 0.34, -0.05]], 0.01);
    s.slab('dark', [0, 0.2, 0.002], [0.1, 0.13, 0.02], [-0.24, 0, 0]).slab('dark', [0, 0.2, -0.14], [0.055, 0.075, 0.3], 0.01).slab('dark', [0, 0.183, -0.38], [0.04, 0.09, 0.2], [0.12, 0, 0], 0.015).rod('dark', [0, 0.16, -0.16], [0, 0.0, -0.14], 0.02, 7).turn('dark', [[0.075, 0.1], [0.075, 0.18], [0, 0.185]], 12, [0.085, 0, -0.1]);
    mg34Barrel(s, [0, 0.2, 0.0], [0, 0, 1], 0.2);
  });
}

function engineDeck(s: Shop) {
  const wheel = twinWheel(0.235, 0.09, 0.09, { hub: 0.075, tyre: 0.045, bolts: 6, cap: 0.05, seg: 14 });
  s.both((k) => { pz4EngineHatch(s, k); s.weld([W, DECK, -2], [W, tail, pz4Rear(tail)], 0.01).weld([W, DECK, fire], [W, DECK, -2], 0.01).weld([W, ledge, fire], [W, ledge, pz4Rear(ledge)], 0.009); });
  s.slab('paint', [0, 1.81, fire - 0.12], [1.0, 0.26, 0.24], 0.012).slab('paint', [0, 1.945, fire - 0.12], [1.05, 0.016, 0.28], [0.08, 0, 0], 0.004);
  s.slab('paint', [0.02, DECK + 0.02, -1.9], [0.2, 0.05, 0.26]);
  for (const x of [-0.99, -0.42, 0.42, 0.99]) s.at([x, 1.92, -2.62], () => { s.at([0, 0, 0], [0, HALF, 0], () => { for (const [m, g] of wheel) s.add('hull', m, g); }); s.rod('paint', [0, -0.3, 0], [0, 0.0, 0], 0.03, 7); });
  s.rod('paint', [-1.2, 1.66, -2.6], [1.2, 1.66, -2.6], 0.02, 7);
  for (const x of [-1.12, 1.12]) s.rod('paint', [x, 1.63, -2.4], [x, 1.66, -2.6], 0.02, 6);
  rolled(s, [0, DECK + 0.1, -2.24], 1.6, 0.095, [0.02, 0, 0], 'tarp', 3);
  ropeCoil(s, [0.95, DECK + 0.005, -2.1], 0.13);
}

function stowage(s: Shop) {
  const f = FENDER + 0.03;
  s.at([1.34, FENDER + 0.01, -1.72], () => {
    s.slab('wood', [0, 0.17, 0], [0.18, 0.34, 1.24], 0.01);
    for (const z of [-0.45, 0.45]) s.slab('paint', [0.0, 0.17, z], [0.195, 0.355, 0.03], 0.003);
    s.path('paint', [[0.096, 0.32, -0.4], [0.096, 0.03, 0.4]], 0.008, 4, 0, 1).path('paint', [[0.096, 0.03, -0.4], [0.096, 0.32, 0.4]], 0.008, 4, 0, 1);
  });
  s.tool('jack', [-1.34, f - 0.02, -2.0]).tool('shovel', [-1.35, f, -1.35]).tool('bar', [-1.42, f, 1.55]).tool('axe', [-1.15, f, 2.02], [0, HALF, 0]);
  s.slab('wood', [-1.35, f + 0.07, -2.42], [0.16, 0.16, 0.24], 0.01);
  s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], [-1.33, f + 0.05, 1.98], 10);
  clip(s, [-1.33, FENDER + 0.002, 1.98], [0, 0, 0], 0.1);
  s.cable([[-0.62, 1.2, 1.98], [-0.35, 1.18, 1.96], [-0.1, 1.17, 1.9], [0.02, 1.2, 1.86]], 0.014);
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
    const n: V3 = [k, 0.325, 0], u: V3 = [0, 0, -k], y = 2.17;
    stamp(s, 'white', c.white, [k * brummSide(y), y, -0.24], n, u, undefined, 0.012);
    stamp(s, 'black', c.black, [k * brummSide(y), y, -0.24], n, u, undefined, 0.012);
    stamp(s, 'white', digits('15', 0.26), [k * brummSide(y), y, 0.12], n, u, undefined, 0.012);
  }
}

function howitzer(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    const r = BRUMM_BALL;
    s.lathe('gun', 'cast', Array.from({ length: 11 }, (_, i) => { const a = (78 - i * 5.6) * (Math.PI / 180); return [Math.sin(a) * r, Math.cos(a) * r]; }), 36);
    s.lathe('gun', 'cast', [[0.185, 0.3], [0.18, 0.345], [0.162, 0.365], [0.16, 0.38]], 30);
    s.lathe('gun', 'dark', [[0.02, 0.352], [0, 0.352]], [0.17, 0.1, -0.02], [0, 0.2, 0], 9);
  });
  s.lathe('barrel', 'paint', [[0.158, 0.36], [0.158, 0.8], [0.162, 0.805], [0.162, 0.83], [0.15, 0.845], [0.125, 0.85], [0.122, 0.89], [0.108, 0.93], [0.1, muzzle - 0.05], [0.112, muzzle - 0.045], [0.112, muzzle - 0.006], [0.106, muzzle], [0.075, muzzle]], 30);
  s.lathe('barrel', 'dark', [[0.075, muzzle - 0.001], [0.073, muzzle - 0.5], [0, muzzle - 0.5]], 20);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.into('barrel', () => { s.stud([Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.6], [Math.cos(a), Math.sin(a), 0], 0.014, 0.01); }); }
}

export function buildBrummbar(def: GroundDef): VehicleModel {
  const s = new Shop(), run = pz4LateRunning(), muzzle = def.gun.barrelLength, [px, py, pz] = def.turret.pivot;
  s.plates(def.plates, paste);
  bow(s);
  casemate(s, px, py);
  roof(s);
  pz4Fenders(s);
  engineDeck(s);
  stowage(s);
  skirts(s);
  pz4RearEnd(s);
  howitzer(s, muzzle);
  return {
    groups: s.build(), running: run,
    stains: [[-0.14, 1.27, -3.08, 0.42], [px, py, pz + muzzle, 0.34], [0.8, 1.15, -2.94, 0.2], [0.3, 1.7, -1.5, -0.3]],
  };
}
