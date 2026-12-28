import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { STUG, STUG_CUPOLA, STUG_DECK, STUG_SHIELD, STUG_SKIRT, stugRoof, stugShieldRing, stugSide, stugSkirtX, stugSlot } from '../../../../content/ww2/germany/stug3g.ts';
import type { PartGeo, VehicleModel } from '../../kit.ts';
import { brake, linkRack, mg34Barrel, notek, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { castSkin, Shop } from '../shop.ts';
import { clip, ropeCoil } from '../stow.ts';
import { DRIVE, IDLER, ROLLERS, stugLink, stugRunning, stugWheel } from './stug3gear.ts';

const HALF = Math.PI / 2, FENDER = STUG.floor, OUT = 1.45, SHEET = 0.036;
const { half: L, foot, top, floor, rear, face, brow, browZ, eave, eaveZ, cheekZ, ridge, ridgeX, wallY, wallZ, deck, noseY, noseZ } = STUG;
const deckAt = (z: number) => { const i = Math.max(0, STUG_DECK.findIndex((p, k) => z <= p[0] && z >= (STUG_DECK[k + 1]?.[0] ?? -9))), [a, b] = [STUG_DECK[i]!, STUG_DECK[i + 1]!]; return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); };

function bow(s: Shop) {
  const lean = Math.atan((noseZ - 2.45) / (noseY - 0.48)), front = (y: number) => 2.45 + ((y - 0.48) * (noseZ - 2.45)) / (noseY - 0.48);
  s.weld([-L, noseY, noseZ + 0.004], [L, noseY, noseZ + 0.004], 0.013).weld([-L, 1.175, 2.342], [L, 1.175, 2.342], 0.01).weld([-L, 0.48, 2.452], [L, 0.48, 2.452], 0.011);
  s.at([0, 0.7, front(0.7)], [HALF + lean, 0, 0], () => {
    linkRack(s, [0, 0, 0], [0, HALF, 0], 10, 0.123, () => { stugLink(s, 0.36, false); });
    for (const x of [-0.66, 0.66]) s.slab('paint', [x, 0.045, 0], [0.034, 0.08, 0.08], 0.006);
  });
  const slope = Math.atan((floor - 1.175) / (2.34 - face)), at = (z: number) => floor - (z - face) * Math.tan(slope);
  const upper = Math.atan((1.175 - noseY) / (noseZ - 2.34)), nose = (z: number) => noseY + ((noseZ - z) * (1.175 - noseY)) / (noseZ - 2.34);
  s.both((k) => {
    s.at([0.5, at(1.99), 1.99], [slope, 0, 0], () => {
      s.slab('paint', [-0.14, 0.004, 0], [0.27, 0.014, 0.42], 0.005).slab('paint', [0.14, 0.004, 0], [0.27, 0.014, 0.42], 0.005);
      for (const x of [-0.225, 0.225]) for (const z of [-0.11, 0.11]) s.lathe('hull', 'cast', [[0, -0.05], [0.022, -0.045], [0.032, -0.02], [0.032, 0.02], [0.022, 0.045], [0, 0.05]], [x, 0.008, z], [0, HALF, 0], 10);
    });
    s.at([L - 0.02, 0, 0], [0, HALF, 0], () => {
      s.extrude('hull', 'cast', [[-2.5, 0.99], [-2.63, 1.06], [-2.72, 1.03], [-2.79, 0.95], [-2.79, 0.86], [-2.74, 0.81], [-2.6, 0.8], [-2.5, 0.72]], 0.036, [0, 0, 0], [0, 0, 0], 0.004);
      s.lathe('hull', 'dark', [[0.036, 0.041], [0, 0.041]], [-2.72, 0.92, 0], 14).lathe('hull', 'dark', [[0, -0.006], [0.036, -0.006]], [-2.72, 0.92, 0], 14);
      s.lathe('hull', 'cast', [[0.054, 0.04], [0.052, 0.048], [0.036, 0.048], [0.036, 0.04]], [-2.72, 0.92, 0], 14);
    });
    s.spin('cast', [[0.31, 0], [0.3, 0.05], [0.22, 0.1], [0, 0.1]], 24, [L, DRIVE.y, DRIVE.z]);
    s.weld([L + 0.002, floor, face], [L + 0.002, brow, browZ], 0.01);
    s.at([1.18, FENDER, 2.02], () => { s.slab('paint', [0, 0.02, 0], [0.2, 0.034, 0.12], 0.006); if (k < 0) s.lamp([0, 0.12, 0], 0.06, [0, 0, 0], 'paint', true).rod('paint', [0, 0.03, 0], [0, 0.08, 0], 0.018, 6); });
  });
  s.at([0.02, nose(2.5), 2.5], () => { s.slab('cast', [0, 0.01, 0], [0.13, 0.06, 0.1], [upper, 0, 0], 0.012); notek(s, [0, 0.19, 0]); });
  s.at([-0.17, nose(2.52), 2.52], () => {
    s.slab('cast', [0, 0.035, 0], [0.13, 0.09, 0.12], [upper, 0, 0], 0.012).rod('steel', [-0.09, 0.09, -0.02], [0.09, 0.09, -0.02], 0.018, 8);
    s.rod('paint', [0, 0.09, -0.02], [0, 0.16, -0.46], 0.027, 9).path('paint', [[-0.075, 0.2, -0.6], [-0.05, 0.165, -0.5], [0, 0.15, -0.46], [0.05, 0.165, -0.5], [0.075, 0.2, -0.6]], 0.018, 6, 0.3, 3);
  });
}

function driverFront(s: Shop, back: (y: number) => number) {
  const lean = -Math.atan((face - browZ) / (brow - floor)), mid = (floor + brow) / 2;
  s.at([0, mid, back(mid) + 0.018], [lean, 0, 0], () => {
    const h = brow - floor, edge = (y: number, k: 1 | -1) => stugSlot(k, back(mid + y));
    for (const [x0, x1, y0, y1] of [[edge(0, 1), 0.415, -h / 2, h / 2], [0.865, L, -h / 2, h / 2], [0.415, 0.865, 0.035, h / 2]] as const) s.slab('paint', [(x0 + x1) / 2, (y0 + y1) / 2, 0], [x1 - x0, y1 - y0, 0.036], 0.006);
    s.slab('dark', [0.64, -0.07, 0], [0.45, 0.2, 0.012], 0).slab('lens', [0.64, -0.075, 0.01], [0.26, 0.03, 0.008], 0);
    s.extrude('hull', 'cast', [[-0.075, 0.03], [-0.02, 0.055], [0.05, 0.055], [0.085, 0.025], [0.085, -0.03], [0.05, -0.05], [-0.075, -0.05]].map(([a, b]): [number, number] => [-a, b]), 0.42, [0.43, 0.01, 0.075], [0, HALF, 0], 0.008);
    for (const x of [0.46, 0.82]) s.slab('cast', [x, -0.11, 0.02], [0.05, 0.13, 0.04], 0.01);
    for (const x of [0.31, 0.47, 0.64, 0.81, 0.91]) s.bolt([x, h / 2 - 0.045, 0.016], [0, 0, 1], 0.027, 0.03, 'cast');
    for (const x of [0.29, 0.38, 0.91]) s.bolt([x, -h / 2 + 0.05, 0.016], [0, 0, 1], 0.027, 0.03, 'cast');
    s.slab('paint', [(edge(0, -1) - L) / 2, 0, 0], [L + edge(0, -1), h, 0.036], 0.006);
    for (const x of [-0.52, -0.7, -0.88]) for (const y of [h / 2 - 0.045, -h / 2 + 0.05]) s.bolt([x, y, 0.016], [0, 0, 1], 0.027, 0.03, 'cast');
  });
  s.slab('paint', [0.64, floor + 0.012, face + 0.09], [0.54, 0.034, 0.09], [0.5, 0, 0], 0.008);
}

function casemate(s: Shop) {
  const back = (y: number) => face - ((y - floor) * (face - browZ)) / (brow - floor);
  driverFront(s, back);
  for (const k of [1, -1] as const) {
    const t = 0.034 * k, prof = ([[brow, browZ], [wallY, wallZ], [stugRoof(stugSlot(k, eaveZ)), eaveZ], [eave, eaveZ]] as const).map(([y, z]): V3 => [stugSlot(k, z) + t, y, z]);
    s.leaf('paint', k > 0 ? [...prof].reverse() : prof, 0.004, 0.012);
    const cap = ([a, b]: [V3, V3]): void => { const n: V3[] = [a, b, [b[0] - t, b[1], b[2]], [a[0] - t, a[1], a[2]]]; s.leaf('paint', k > 0 ? n.reverse() : n, 0.004, 0.01); };
    cap([prof[0]!, prof[1]!]); cap([prof[1]!, prof[2]!]);
    s.weld(prof[0]!, prof[3]!, 0.01).weld([stugSlot(k, browZ), brow, browZ + 0.004], [k * L, brow, browZ + 0.004], 0.011);
    s.slab('paint', [k * (foot + 0.014), floor + 0.05, (cheekZ + rear) / 2], [0.036, 0.1, cheekZ - rear + 0.05], 0.008).slab('paint', [k * (L + foot) / 2, floor + 0.05, cheekZ + 0.014], [foot - L, 0.1, 0.036], 0.008);
    for (let i = 0; i < 6; i++) s.bolt([k * (foot + 0.03), floor + 0.055, cheekZ - 0.1 - i * 0.37], [k, 0, 0], 0.018, 0.016);
  }
  s.both((k) => {
    s.weld([L, floor + 0.01, cheekZ], [L, eave, eaveZ], 0.01).weld([foot, floor + 0.01, cheekZ], [top, eave, eaveZ], 0.012).weld([top, eave, eaveZ], [top, eave, rear], 0.01).weld([top, eave, rear], [foot, floor + 0.01, rear], 0.011);
    s.bolts([ridgeX + 0.05, stugRoof(ridgeX + 0.05) + 0.002, eaveZ - 0.05], [top - 0.05, stugRoof(top - 0.05) + 0.002, eaveZ - 0.05], 5, [0.2, 1, 0], 0.013).bolts([top - 0.04, stugRoof(top - 0.04) + 0.002, eaveZ - 0.2], [top - 0.04, stugRoof(top - 0.04) + 0.002, rear + 0.08], 7, [0.2, 1, 0], 0.013);
    s.handle([stugSide(1.72), 1.72, -0.46], [stugSide(1.72), 1.72, -0.26], [1, 0.14, 0], 0.04);
    s.eye([1.04, stugRoof(1.04), 0.52], [0, 0.6, 0], 0.042, 0.013).eye([1.04, stugRoof(1.04), -0.62], [0, -0.6, 0], 0.042, 0.013);
    s.whip([k > 0 ? 1.02 : 1.0, 1.7, rear - 0.05], 2.1, 0.05).slab('paint', [1.0, 1.69, rear - 0.05], [0.12, 0.03, 0.12], 0.006);
    s.slab('paint', [1.02, 1.52, rear - 0.02], [0.13, 0.3, 0.04], 0.01);
  });
  s.weld([-ridgeX, ridge, rear], [ridgeX, ridge, rear], 0.01);

  const tilt = Math.atan((ridge - eave) / (top - ridgeX));
  s.at([-0.68, stugRoof(-0.68), -0.48], [0, 0, tilt], () => {
    for (const z of [-0.125, 0.125]) s.slab('paint', [0, 0.014, z], [0.62, 0.03, 0.24], 0.01).handle([-0.05, 0.028, z], [0.05, 0.028, z], [0, 1, 0], 0.028);
    for (const x of [-0.24, 0.24]) for (const z of [-0.25, 0.25]) s.rod('cast', [x - 0.045, 0.024, z], [x + 0.045, 0.024, z], 0.022, 7).slab('cast', [x, 0.032, z * 0.8], [0.08, 0.012, 0.07], 0.004);
  });
  s.at([-0.56, stugRoof(-0.56), 0.1], () => {
    const low = 0.05, high = 0.47;
    s.leaf('paint', [[-0.29, low - 0.03, 0.05], [0.27, low - 0.05, 0.05], [0.22, high, -0.07], [-0.24, high, -0.07]], SHEET, 0.01);
    s.leaf('paint', [[-0.29, low - 0.03, 0.05], [-0.24, high, -0.07], [-0.32, high - 0.03, -0.2], [-0.39, low - 0.03, -0.12]], SHEET, 0.01).leaf('paint', [[0.27, low - 0.05, 0.05], [0.37, low - 0.05, -0.12], [0.3, high - 0.03, -0.2], [0.22, high, -0.07]], SHEET, 0.01);
    s.slab('dark', [0, 0.22, 0.004], [0.13, 0.17, 0.02], [-0.28, 0, 0]);
    s.slab('dark', [0, 0.207, -0.14], [0.055, 0.075, 0.3], 0.01).slab('dark', [0, 0.19, -0.38], [0.04, 0.09, 0.2], [0.12, 0, 0], 0.015).rod('dark', [0, 0.17, -0.16], [0, 0.0, -0.14], 0.024, 7).turn('dark', [[0.075, 0.11], [0.075, 0.19], [0, 0.195]], 12, [0.085, 0, -0.1]);
    for (const x of [-0.2, 0.18]) s.slab('paint', [x, 0.03, 0.0], [0.07, 0.05, 0.12], 0.01);
    mg34Barrel(s, [0, 0.207, 0.02], [0, 0, 1], 0.42);
  });
  s.turn('cast', [[0.14, -0.02], [0.14, 0.012], [0.12, 0.03], [0.09, 0.05], [0, 0.055]], 20, [-0.56, stugRoof(-0.56), 0.5]);
  for (const [x, z] of [[-0.95, 0.56], [0.95, 0.56], [0, -0.14], [0.96, -0.66]] as const) s.turn('cast', [[0.038, -0.01], [0.036, 0.012], [0, 0.016]], 10, [x, stugRoof(x), z]);
  s.at([0.54, stugRoof(0.54) + 0.004, 0.36], [0, 0, -tilt], () => {
    s.slab('paint', [0, 0.008, 0], [0.3, 0.02, 0.44], [0, -0.72, 0], 0.006);
    for (const d of [-0.13, 0.13]) s.slab('paint', [Math.cos(0.72) * d, 0.024, Math.sin(0.72) * d], [0.03, 0.03, 0.46], [0, -0.72, 0], 0.006);
    s.slab('cast', [-0.02, 0.09, 0], [0.11, 0.16, 0.1], 0.02).slab('lens', [-0.02, 0.115, 0.052], [0.07, 0.055, 0.008]);
  });
  cupola(s);
}

function cupola(s: Shop) {
  const { at: c, r, h } = STUG_CUPOLA, n = 16;
  const ring = (f: (a: number) => [number, number]): V3[] => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2, [q, y] = f(a), x = c[0] + Math.cos(a) * q; return [x, y, c[2] - Math.sin(a) * q]; });
  const front = (a: number) => Math.max(0, -Math.sin(a - 0.35)) ** 1.5;
  const base = ring((a) => [0.41 + 0.27 * front(a), 0]).map((p): V3 => [Math.min(p[0], top - 0.03), stugRoof(p[0]) - 0.012, p[2]]);
  s.add('hull', 'cast', castSkin([base, ring((a) => [0.4 + 0.12 * front(a), c[1] + 0.12]), ring(() => [0.395, c[1] + 0.158])], 2, 2));
  s.at(c, () => {
    s.turn('cast', [[0.39, 0.14], [0.425, 0.148], [0.425, 0.17], [0.31, 0.172]], 30);
    s.turn('dark', [[r - 0.055, 0.17], [r - 0.055, h - 0.015]], 24);
    for (let i = 0; i < 7; i++) s.at([0, 0, 0], [0, (i / 7) * Math.PI * 2, 0], () => {
      s.block('lens', [0, 0.202, r - 0.045], [0.22, 0.046, 0.02], 'Z');
      s.at([0, 0, 0], [0, Math.PI / 7, 0], () => { s.block('cast', [0, 0.203, r - 0.03], [0.036, 0.066, 0.05], 'XxZ'); });
    });
    s.turn('cast', [[r - 0.03, h - 0.018], [r, h - 0.016], [r, h], [0.255, h + 0.002]], 30);
    s.turn('paint', [[0.255, h - 0.004], [0.25, h + 0.014], [0.235, h + 0.02], [0, h + 0.024]], 24);
    s.rod('paint', [-0.07, h + 0.012, -0.26], [0.07, h + 0.012, -0.26], 0.022, 8).slab('paint', [0, h + 0.026, -0.18], [0.12, 0.012, 0.16], 0.004).handle([-0.05, h + 0.022, 0.06], [0.05, h + 0.022, 0.06], [0, 1, 0], 0.03);
  });
}

function fenders(s: Shop) {
  s.both(() => {
    const x = (L + OUT) / 2, w = OUT - L;
    s.slab('paint', [x, FENDER - SHEET / 2, 0.06], [w, SHEET, 4.72], 0.006).slab('paint', [OUT - 0.017, FENDER - 0.045, 0.06], [0.034, 0.07, 4.72], 0.006);
    for (const z of [2.0, 1.62, -0.95, -1.4, -1.85]) s.block('paint', [1.34, FENDER + 0.004, z], [0.2, 0.008, 0.022], 'YZz');
    s.slab('paint', [x, FENDER - 0.075, 2.52], [w, SHEET, 0.27], [0.55, 0, 0], 0.006).slab('paint', [x, FENDER - 0.075, -2.42], [w, SHEET, 0.3], [-0.42, 0, 0], 0.006);
    for (const z of [2.41, -2.29]) { s.rod('paint', [L + 0.04, FENDER + 0.006, z], [OUT - 0.03, FENDER + 0.006, z], 0.016, 7); for (const q of [1.05, 1.36]) s.block('paint', [q, FENDER + 0.008, z], [0.06, 0.016, 0.12], 'XxYzZ'); }
    for (const z of ROLLERS) s.rod('base', [L, 1.01, z], [1.14, 1.01, z], 0.05, 10).slab('base', [L + 0.02, 1.01, z], [0.05, 0.2, 0.2], 0.015);
    for (const z of [1.66, -1.5]) s.rod('base', [1.03, 1.08, z], [1.03, 0.74, z], 0.055, 12).rod('steel', [1.03, 0.76, z], [1.03, 0.5, z], 0.035, 9).slab('cast', [1.0, 1.08, z], [0.13, 0.1, 0.16], 0.02);
    for (let i = 0; i < 6; i++) s.slab('cast', [0.99, 0.62, 1.435 - i * 0.574 + (i === 5 ? 0 : -0.29)], [0.09, 0.1, 0.08], 0.01).spin('cast', [[0.1, 0], [0.1, 0.05], [0.07, 0.08], [0, 0.08]], 14, [L, 0.45, 1.435 - i * 0.574 + 0.3]);
    s.spin('cast', [[0.14, 0], [0.13, 0.05], [0.09, 0.08], [0.09, 0.14], [0, 0.15]], 18, [L, IDLER.y, IDLER.z]);
  });
}

function cushion(s: Shop, c: V3, w: number, l: number) {
  const ring = (q: number, y: number): V3[] => Array.from({ length: 20 }, (_, i): V3 => { const a = (-i / 10) * Math.PI, u = Math.cos(a), v = Math.sin(a), p = 0.4; return [Math.sign(u) * Math.abs(u) ** p * (w - q), y, Math.sign(v) * Math.abs(v) ** p * (l - q)]; });
  s.at(c, () => { s.add('hull', 'dark', castSkin([ring(0.02, 0), ring(0.02, 0.026)], 1, 1)).add('hull', 'paint', castSkin([ring(0.012, 0.022), ring(0, 0.03), ring(0.004, 0.062), ring(0.03, 0.085), ring(w - 0.01, 0.094)], 1, 2)); });
}

function engineDeck(s: Shop) {
  const pitch = (z: number) => Math.atan((deckAt(z + 0.05) - deckAt(z - 0.05)) / 0.1);
  s.both(() => {
    s.at([0.48, deckAt(-1.2), -1.2], [-pitch(-1.2), 0, 0], () => {
      s.slab('paint', [0, 0.006, 0], [0.78, 0.024, 0.78], 0.008);
      for (const x of [-0.17, 0.17]) cushion(s, [x, 0.016, 0.02], 0.135, 0.33);
      for (const z of [-0.27, 0.27]) s.rod('cast', [0.4, 0.024, z - 0.05], [0.4, 0.024, z + 0.05], 0.022, 8);
    });
    s.at([0, 0, 0], () => {
      const x0 = L, x1 = 1.19, z0 = -0.8, z1 = -1.76, h = 1.52;
      s.slab('paint', [x1, (FENDER + h) / 2, (z0 + z1) / 2], [SHEET, h - FENDER, z0 - z1]);
      for (const z of [z0, z1]) s.slab('paint', [(x0 + x1) / 2, (FENDER + h) / 2, z], [x1 - x0, h - FENDER, SHEET]);
      s.mesh([(x0 + x1) / 2, h, (z0 + z1) / 2], x1 - x0, z0 - z1, 4, 16, [0, 0, 0], 'steel');
      for (const z of [-1.12, -1.44]) s.slab('paint', [(x0 + x1) / 2, h + 0.012, z], [x1 - x0, 0.012, 0.03]);
    });
    s.at([0.55, deckAt(-2.08), -2.08], [-pitch(-2.08), 0, 0], () => { s.slab('paint', [0, 0.006, 0], [0.6, 0.024, 0.52], 0.008); cushion(s, [0, 0.016, 0], 0.235, 0.17); });
    s.weld([L, deck, rear], [L, deckAt(-1.6), -1.6], 0.009).weld([L, deckAt(-1.6), -1.6], [L, 1.353, -2.45], 0.009).weld([L, 1.353, -2.45], [L, 1.27, -2.566], 0.01).weld([L, 1.27, -2.566], [L, 0.93, -2.662], 0.01);
    s.eye([0.86, deckAt(-2.42), -2.42], [0, 0.5, 0], 0.04, 0.012);
  });
}

function rack(s: Shop, wheel: PartGeo) {
  const y = (z: number) => 1.93 + (z + 1.55) * 0.1;
  s.both(() => {
    s.path('paint', [[0.96, y(-1.5), -1.5], [0.96, y(-2.62), -2.62]], 0.016, 6);
    for (const z of [-1.5, -2.05, -2.5]) s.rod('paint', [0.94, deckAt(z) - 0.02, z], [0.96, y(z), z], 0.018, 6);
    s.at([0.62, deckAt(-2.1) + 0.26, -2.1], [0, 0, HALF], () => { s.at([0, 0, 0], [0.24, 0, 0], () => { for (const [m, g] of wheel) s.add('hull', m, g); }); });
  });
  for (const [z, d] of [[-1.5, 0], [-2.62, 0], [-2.62, -0.2]] as const) s.rod('paint', [-0.96, y(z) + d, z], [0.96, y(z) + d, z], 0.014, 6);
}

function tail(s: Shop) {
  const z = (y: number) => -2.565 - ((1.27 - y) * 0.095) / 0.34, tilt = -HALF - 0.27;
  s.weld([-L, 1.27, -2.567], [L, 1.27, -2.567], 0.011).weld([-L, 1.353, -2.45], [L, 1.353, -2.45], 0.009);
  s.at([0.2, 1.12, z(1.12)], [tilt, 0, 0], () => {
    s.turn('cast', [[0.105, 0], [0.105, 0.02], [0.09, 0.028], [0.082, 0.02], [0, 0.02]], 26);
    for (const x of [-0.125, 0.125]) s.turn('cast', [[0.042, 0], [0.042, 0.018], [0, 0.02]], 14, [x, 0, x * 0.4]).bolt([x, 0.016, x * 0.4], [0, 1, 0], 0.02, 0.016);
  });
  for (const x of [-0.42, 0.36]) for (const y of [1.2, 1.11, 1.02]) s.bolt([x, y, z(y)], [0, 0, -1], 0.017, 0.014);
  const guide: V3[] = [[0.68, 0.94, -2.62], [0.68, 0.62, -2.4], [-0.68, 0.62, -2.4], [-0.68, 0.94, -2.62]];
  s.leaf('paint', guide, SHEET, 0.014);
  for (const x of [-0.4, 0, 0.4]) s.slab('paint', [x, 0.78, -2.514], [0.03, 0.36, 0.02], [-0.6, 0, 0], 0.004);
  s.both(() => {
    s.leaf('paint', [[0.68, 0.94, -2.62], [0.68, 0.94, -2.3], [0.68, 0.62, -2.2], [0.68, 0.62, -2.4]], SHEET, 0.012);
    s.path('rust', [[0.6, 0.72, -2.25], [0.61, 0.64, -2.36], [0.62, 0.57, -2.46]], 0.042, 10, 0.4, 3).rod('dark', [0.619, 0.585, -2.44], [0.6205, 0.566, -2.463], 0.034, 10);
    s.at([0.83, 0.78, -2.4], () => {
      s.slab('cast', [0, 0, 0.08], [0.2, 0.26, 0.24], 0.03).slab('cast', [0, 0, -0.08], [0.07, 0.15, 0.16], 0.025);
      s.rod('steel', [-0.075, 0, -0.1], [0.075, 0, -0.1], 0.03, 10).rod('cast', [-0.09, 0.12, 0.05], [0.09, 0.12, 0.05], 0.035, 9);
    });
  });
  s.lathe('hull', 'base', [[0, -0.05], [0.05, -0.045], [0.055, 0], [0.05, 0.01]], [1.2, FENDER + 0.055, -2.18], [0, Math.PI, 0], 12).lathe('hull', 'redlamp', [[0.044, 0.008], [0, 0.018]], [1.2, FENDER + 0.055, -2.18], [0, Math.PI, 0], 12);
}

function stowage(s: Shop) {
  const f = FENDER + 0.03;
  s.tool('shovel', [1.35, f, -1.05]).tool('axe', [1.33, f, 1.62], [0, Math.PI, 0]).tool('bar', [1.41, f, -1.2]).tool('jack', [-1.32, f - 0.02, -1.98]).tool('cutters', [-1.33, f, -1.1]).tool('sledge', [-1.41, f, -1.35]);
  s.slab('wood', [-1.33, f + 0.07, -0.78], [0.18, 0.15, 0.3], 0.01);
  s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], [1.34, f + 0.05, -1.98], 10);
  clip(s, [1.34, FENDER + 0.002, -1.98], [0, 0, 0], 0.1);
  s.cable([[-1.35, f, 1.5], [-1.38, f, 0.9], [-1.35, f, 0.1], [-1.36, f, -0.5]], 0.014).cable([[1.36, f, 1.05], [1.38, f, 0.4], [1.35, f, -0.4]], 0.014);
  ropeCoil(s, [-0.72, deckAt(-0.75) + 0.02, -0.76], 0.12);
}

function skirts(s: Shop) {
  const x = (y: number, d = 0) => stugSkirtX(y) + d, high = STUG_SKIRT.slice(1, 5), low = [STUG_SKIRT[5], STUG_SKIRT[6], STUG_SKIRT[0]], cuts = [2.06, 1.04, 0.04, -0.94, -1.98];
  const along = (edge: [number, number][], z: number) => { for (let i = 0; i + 1 < edge.length; i++) { const [a, b] = [edge[i], edge[i + 1]]; if ((z - a[0]) * (z - b[0]) <= 1e-9) return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); } return edge[0][1]; };
  s.both((k) => {
    s.path('paint', [[1.55, 1.42, 1.62], [1.6, 1.7, 1.0], [1.6, 1.72, 0], [1.6, 1.72, -1.6], [1.57, 1.56, -1.95]], 0.019, 6, 0.1, 2);
    for (const [z, y] of [[0.75, 1.7], [-0.55, 1.72]] as const) s.rod('paint', [stugSide(1.86), 1.86, z], [1.6, y, z], 0.016, 6).rod('paint', [stugSide(1.45), 1.45, z], [1.58, y - 0.04, z], 0.013, 5).block('paint', [stugSide(1.84) + 0.006, 1.84, z], [0.014, 0.12, 0.1], 'XYyZz');
    s.rod('paint', [1.2, FENDER, -1.7], [1.59, 1.68, -1.7], 0.014, 5).rod('paint', [1.2, FENDER, 1.6], [1.55, 1.44, 1.58], 0.014, 5);
    for (const z of [1.45, 0.55, -0.45, -1.45]) s.slab('paint', [1.5, FENDER - 0.03, z], [0.13, 0.012, 0.045]).slab('paint', [x(FENDER, -0.016), FENDER + 0.01, z], [0.012, 0.09, 0.045]);
    cuts.slice(1).forEach((z1, i) => {
      const z0 = cuts[i] - 0.006, z = z1 + 0.006, kink = high.filter((p) => p[0] < z0 - 0.01 && p[0] > z + 0.01), sink = low.filter((p) => p[0] < z0 - 0.01 && p[0] > z + 0.01), out = i % 2 ? 0.01 : 0, bend = [0.012, -0.008, 0.016, 0.004][(i + (k < 0 ? 2 : 0)) % 4];
      const pts: [number, number][] = [[z0, along(low, z0)], ...sink.slice().reverse(), [z, along(low, z)], [z, along(high, z)], ...kink.slice().reverse(), [z0, along(high, z0)]];
      s.leaf('paint', pts.map(([q, y]): V3 => [x(y, out + bend * (1.75 - y)), y, q]), 0.007);
      for (const t of [0.22, 0.78]) {
        const q = z0 + (z - z0) * t, y = along(high, q);
        s.leaf('paint', [[x(y, out + 0.004), y - 0.08, q + 0.06], [x(y, out + 0.004), y - 0.08, q - 0.06], [x(y, out + 0.004), y + 0.05, q - 0.012], [x(y, out + 0.004), y + 0.05, q + 0.012]], 0.012, 0.012);
        for (const d of [-0.035, 0.035]) s.stud([x(y, out + 0.004), y - 0.055, q + d], [1, 0, 0], 0.011, 0.008);
        s.stud([x(1.3, out + 0.004), 1.3, q], [1, 0, 0], 0.012, 0.008);
      }
    });
  });
  const c = crossBars(0.32), small = crossBars(0.28);
  for (const k of [1, -1]) {
    const n: V3 = [k, -0.135, 0], u: V3 = [0, 0, -k], at = (z: number, y: number): V3 => [k * x(y, 0.026), y, z];
    stamp(s, 'white', c.white, at(-0.45, 1.36), n, u);
    stamp(s, 'black', c.black, at(-0.45, 1.36), n, u);
    stamp(s, 'white', digits('214', 0.27), at(0.54, 1.38), n, u);
  }
  stamp(s, 'white', small.white, [-0.7, 1.1, -2.616], [0, 0.27, -1], [-1, 0, 0]);
  stamp(s, 'black', small.black, [-0.7, 1.1, -2.616], [0, 0.27, -1], [-1, 0, 0]);
}

function gun(s: Shop, muzzle: number) {
  const rings = STUG_SHIELD.map(stugShieldRing).map((r) => [...r].reverse());
  s.into('gun', () => {
    s.add('gun', 'cast', castSkin([rings[0].map((p): V3 => [p[0] * 0.9, p[1] * 0.9, p[2] - 0.02]), ...rings], 3, 2));
    s.lathe('gun', 'cast', [[0.115, 1.14], [0.132, 1.165], [0.132, 1.2], [0.116, 1.235], [0.085, 1.248], [0.068, 1.24]], 24);
    s.lathe('gun', 'cast', [[0.05, 0.5], [0.048, 0.632], [0.032, 0.636]], [0.14, 0.26, 0], 14).lathe('gun', 'dark', [[0.033, 0.633], [0, 0.633]], [0.14, 0.26, 0], 10);
    s.eye([0, 0.395, 0.36], [0, HALF, 0], 0.045, 0.016);
    s.slab('dark', [0, 0.06, -0.04], [0.5, 0.5, 0.1], 0.02);
  });
  s.lathe('barrel', 'paint', [[0.07, 1.18], [0.07, 1.6], [0.067, 1.65], [0.06, muzzle - 0.43], [0.06, muzzle - 0.38]], 22);
  brake(s, muzzle, 0.092, 0.0375, 0.4);
}

export function buildStuG3G(def: GroundDef): VehicleModel {
  const s = new Shop(), wheel = stugWheel(), muzzle = def.gun.barrelLength, [px, py, pz] = def.turret.pivot;
  s.plates(def.plates, paste);
  bow(s);
  casemate(s);
  fenders(s);
  engineDeck(s);
  rack(s, wheel);
  tail(s);
  stowage(s);
  skirts(s);
  gun(s, muzzle);
  return {
    groups: s.build(), running: stugRunning(wheel),
    stains: [[px, py, pz + muzzle - 0.1, 0.32], [0.62, 0.57, -2.48, 0.3], [-0.62, 0.57, -2.48, 0.3], [0.3, 1.6, -1.2, -0.3]],
  };
}
