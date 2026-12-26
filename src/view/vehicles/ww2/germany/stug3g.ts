import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { STUG, STUG_CUPOLA, STUG_DECK, STUG_SHIELD, STUG_SKIRT, stugRoof, stugShieldRing, stugSide, stugSkirtX } from '../../../../content/ww2/germany/stug3g.ts';
import { xf, type PartGeo, type RunningGear, type VehicleModel } from '../../kit.ts';
import { brake, linkRack, mg34Barrel, notek, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { part, row, spareLink, sprocket, steelLink, swingArm, twinWheel, type LinkOptions } from '../running.ts';
import { castSkin, Shop } from '../shop.ts';
import { bucket, clip, rolled, ropeCoil, tarp } from '../stow.ts';

const HALF = Math.PI / 2, FENDER = STUG.floor, OUT = 1.45, WHEEL = 0.26;
const { half: L, foot, top, floor, rear, face, brow, browZ, eave, eaveZ, cheekZ, ridge, ridgeX, slotL, slotR, wallY, wallZ, deck, noseY, noseZ } = STUG;
const DRIVE = { y: 0.714, z: 2.22, r: 0.375 }, IDLER = { y: 0.782, z: -2.08, r: 0.375 }, ROLLERS = [1.314, 0.046, -1.011];
const LINK: LinkOptions = { w: 0.4, pitch: 0.12, horns: [0], hornH: 0.085, hornW: 0.05, bars: 'single', windows: [0.12, -0.12] }, SPARE = { ...LINK, w: 0.36, spare: true };
const deckAt = (z: number) => { const i = z > STUG_DECK[1][0] ? 0 : 1, [a, b] = [STUG_DECK[i], STUG_DECK[i + 1]]; return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); };

function bow(s: Shop) {
  const lean = Math.atan((noseZ - 2.45) / (noseY - 0.48)), front = (y: number) => 2.45 + ((y - 0.48) * (noseZ - 2.45)) / (noseY - 0.48);
  s.weld([-L, noseY, noseZ + 0.004], [L, noseY, noseZ + 0.004], 0.013).weld([-L, 1.175, 2.342], [L, 1.175, 2.342], 0.01).weld([-L, 0.48, 2.452], [L, 0.48, 2.452], 0.011);
  s.at([0, 0.76, front(0.76)], [HALF + lean, 0, 0], () => {
    linkRack(s, [0, 0, 0], [0, HALF, 0], 11, 0.123, () => { spareLink(s, SPARE); });
    for (const x of [-0.72, 0.72]) s.slab('paint', [x, 0.045, 0], [0.03, 0.08, 0.3], 0.006);
  });
  const slope = Math.atan((floor - 1.175) / (2.34 - face)), at = (z: number) => floor - (z - face) * Math.tan(slope);
  s.both((k) => {
    s.at([0.5, at(1.97), 1.97], [slope, 0, 0], () => {
      s.slab('paint', [0, 0.014, 0], [0.52, 0.03, 0.42], 0.012).slab('dark', [0, 0.031, 0], [0.006, 0.004, 0.4]);
      for (const x of [-0.24, 0.24]) for (const z of [-0.12, 0.12]) s.slab('cast', [x, 0.034, z], [0.1, 0.02, 0.07], 0.006).rod('cast', [x * 1.06, 0.042, z - 0.04], [x * 1.06, 0.042, z + 0.04], 0.018, 7);
      s.handle([-0.1, 0.03, 0.12], [-0.02, 0.03, 0.12], [0, 1, 0], 0.03).handle([0.02, 0.03, -0.12], [0.1, 0.03, -0.12], [0, 1, 0], 0.03);
    });
    s.at([L - 0.12, noseY - 0.06, noseZ - 0.02], () => {
      for (const x of [-0.05, 0.05]) s.extrude('hull', 'cast', [[-0.02, -0.1], [-0.14, -0.06], [-0.17, 0.01], [-0.12, 0.08], [-0.02, 0.11]], 0.028, [x - 0.014, 0, 0], [0, HALF, 0], 0);
      s.rod('steel', [-0.08, 0, 0.11], [0.08, 0, 0.11], 0.022, 7).shackle([0, -0.04, 0.09], [0.3, 0, 0], 0.85);
    });
    s.spin('cast', [[0.31, 0], [0.3, 0.05], [0.22, 0.1], [0, 0.1]], 24, [L, DRIVE.y, DRIVE.z]);
    s.weld([L + 0.002, 0.48, 2.45], [L + 0.002, noseY, noseZ], 0.011).weld([L + 0.002, floor, face], [L + 0.002, brow, browZ], 0.01);
    s.at([1.18, FENDER, 2.02], () => { s.slab('paint', [0, 0.02, 0], [0.2, 0.03, 0.12], 0.006); if (k < 0) s.lamp([0, 0.12, 0], 0.06, [0, 0, 0], 'paint', true); });
  });
  notek(s, [0.42, 1.38, 2.42]);
  s.path('dark', [[0.42, 1.25, 2.4], [0.44, 1.2, 2.3], [0.8, 1.2, 2.24]], 0.007, 5);
  s.at([-0.11, 1.2, 2.18], [0.1, 0, 0], () => {
    s.slab('cast', [0, 0.02, 0.1], [0.2, 0.04, 0.12], 0.01).rod('paint', [-0.02, 0.05, 0.1], [-0.02, 0.07, -0.36], 0.024, 8).slab('cast', [-0.02, 0.07, -0.42], [0.16, 0.05, 0.12], 0.015).rod('steel', [-0.09, 0.05, 0.1], [0.09, 0.05, 0.1], 0.016, 7);
  });
}

function casemate(s: Shop) {
  const back = (y: number) => face - ((y - floor) * (face - browZ)) / (brow - floor);
  s.at([0.64, 1.4, back(1.4)], () => {
    s.slab('cast', [0, 0, 0.05], [0.52, 0.19, 0.11], 0.03).slab('dark', [0, -0.015, 0.104], [0.36, 0.075, 0.014]).slab('lens', [0, -0.015, 0.112], [0.24, 0.022, 0.006]).slab('cast', [0, 0.085, 0.09], [0.46, 0.03, 0.12], [-0.2, 0, 0], 0.01);
    for (const x of [-0.2, 0.2]) s.rod('cast', [x - 0.03, 0.105, 0.05], [x + 0.03, 0.105, 0.05], 0.022, 8);
  });
  for (const x of [0.44, 0.565, 0.69, 0.815, 0.91]) s.bolt([x, brow - 0.035, back(brow - 0.035)], [0, 0, 1], 0.024, 0.016, 'cast');
  for (const x of [-0.6, -0.72, -0.86]) for (const y of [brow - 0.04, floor + 0.06]) s.bolt([x, y, back(y)], [0, 0, 1], 0.024, 0.016, 'cast');
  linkRack(s, [-0.74, 1.434, back(1.434)], [HALF, 0, 0], 2, 0.123, () => { spareLink(s, { ...SPARE, w: 0.34 }); });
  s.weld([slotL, brow, browZ + 0.004], [L, brow, browZ + 0.004], 0.011).weld([-L, brow, browZ + 0.004], [slotR, brow, browZ + 0.004], 0.011);
  for (const [x, k] of [[slotL, 1], [slotR, -1]] as const) {
    const t = 0.03 * k, y1 = stugRoof(x), prof: V3[] = [[x + t, brow, browZ], [x + t, wallY, wallZ], [x + t, y1, eaveZ], [x + t, eave, eaveZ]];
    s.leaf('paint', k > 0 ? [...prof].reverse() : prof, 0.004, 0.012);
    const top4 = ([a, b]: [V3, V3]): void => { const n: V3[] = [a, b, [b[0] - t, b[1], b[2]], [a[0] - t, a[1], a[2]]]; s.leaf('paint', k > 0 ? n.reverse() : n, 0.004, 0.01); };
    top4([prof[0]!, prof[1]!]); top4([prof[1]!, prof[2]!]);
    s.weld([x + t, brow, browZ], [x + t, eave, eaveZ], 0.01);
  }
  s.both((k) => {
    s.weld([L, floor + 0.01, cheekZ], [L, eave, eaveZ], 0.01).weld([foot, floor + 0.01, cheekZ], [top, eave, eaveZ], 0.012).weld([top, eave, eaveZ], [top, eave, rear], 0.01).weld([top, eave, rear], [foot, floor + 0.01, rear], 0.011);
    s.bolts([ridgeX + 0.05, stugRoof(ridgeX + 0.05) + 0.002, eaveZ - 0.05], [top - 0.05, stugRoof(top - 0.05) + 0.002, eaveZ - 0.05], 5, [0.2, 1, 0], 0.013).bolts([top - 0.04, stugRoof(top - 0.04) + 0.002, eaveZ - 0.2], [top - 0.04, stugRoof(top - 0.04) + 0.002, rear + 0.08], 7, [0.2, 1, 0], 0.013);
    s.handle([stugSide(1.72), 1.72, -0.32], [stugSide(1.72), 1.72, -0.12], [1, 0.14, 0], 0.04);
    s.eye([1.04, stugRoof(1.04), 0.64], [0, 0.6, 0], 0.042, 0.013).eye([1.04, stugRoof(1.04), -0.5], [0, -0.6, 0], 0.042, 0.013);
    s.whip([k > 0 ? 1.02 : 1.0, 1.7, rear - 0.05], 2.1, 0.05).slab('paint', [1.0, 1.69, rear - 0.05], [0.12, 0.03, 0.12], 0.006);
    s.slab('paint', [1.02, 1.52, rear - 0.02], [0.13, 0.3, 0.04], 0.01);
  });
  s.weld([-ridgeX, ridge, rear], [ridgeX, ridge, rear], 0.01);

  const tilt = Math.atan((ridge - eave) / (top - ridgeX));
  s.at([-0.68, stugRoof(-0.68), -0.36], [0, 0, tilt], () => {
    for (const z of [-0.125, 0.125]) s.slab('paint', [0, 0.014, z], [0.62, 0.03, 0.24], 0.01).handle([-0.05, 0.028, z], [0.05, 0.028, z], [0, 1, 0], 0.028);
    for (const x of [-0.24, 0.24]) for (const z of [-0.25, 0.25]) s.rod('cast', [x - 0.045, 0.024, z], [x + 0.045, 0.024, z], 0.022, 7).slab('cast', [x, 0.032, z * 0.8], [0.08, 0.012, 0.07], 0.004);
  });
  s.at([-0.56, stugRoof(-0.56), 0], () => {
    s.leaf('paint', [[-0.27, 0.02, 0.05], [0.25, -0.02, 0.05], [0.25, 0.36, -0.04], [-0.27, 0.36, -0.04]], 0.01).leaf('paint', [[-0.27, 0.02, 0.05], [-0.27, 0.36, -0.04], [-0.36, 0.32, -0.16], [-0.36, 0.02, -0.08]], 0.01).leaf('paint', [[0.25, -0.02, 0.05], [0.34, -0.03, -0.08], [0.34, 0.32, -0.16], [0.25, 0.36, -0.04]], 0.01);
    s.slab('dark', [0, 0.19, 0.012], [0.1, 0.13, 0.02], [-0.24, 0, 0]);
    s.slab('dark', [0, 0.187, -0.14], [0.055, 0.075, 0.3], 0.01).slab('dark', [0, 0.17, -0.38], [0.04, 0.09, 0.2], [0.12, 0, 0], 0.015).rod('dark', [0, 0.15, -0.16], [0, 0.0, -0.14], 0.02, 7).turn('dark', [[0.075, 0.09], [0.075, 0.17], [0, 0.175]], 12, [0.085, 0, -0.1]);
    mg34Barrel(s, [0, 0.187, 0.02], [0, 0, 1], 0.42);
  });
  s.turn('cast', [[0.14, -0.02], [0.14, 0.012], [0.12, 0.03], [0.09, 0.05], [0, 0.055]], 20, [-0.56, stugRoof(-0.56), 0.55]);
  for (const [x, z] of [[-0.95, 0.68], [0.95, 0.68], [0, -0.02], [0.96, -0.56]] as const) s.turn('cast', [[0.038, -0.01], [0.036, 0.012], [0, 0.016]], 10, [x, stugRoof(x), z]);
  s.at([0.54, stugRoof(0.54) + 0.004, 0.46], [0, 0, -tilt], () => {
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
      s.block('lens', [0, 0.202, r - 0.045], [0.17, 0.036, 0.02], 'Z');
      s.at([0, 0, 0], [0, Math.PI / 7, 0], () => { s.block('cast', [0, 0.203, r - 0.03], [0.075, 0.066, 0.06], 'XxZ'); });
    });
    s.turn('cast', [[r - 0.03, h - 0.018], [r, h - 0.016], [r, h], [0.255, h + 0.002]], 30);
    s.turn('paint', [[0.255, h - 0.004], [0.25, h + 0.014], [0.235, h + 0.02], [0, h + 0.024]], 24);
    s.rod('paint', [-0.07, h + 0.012, -0.26], [0.07, h + 0.012, -0.26], 0.022, 8).slab('paint', [0, h + 0.026, -0.18], [0.12, 0.012, 0.16], 0.004).handle([-0.05, h + 0.022, 0.06], [0.05, h + 0.022, 0.06], [0, 1, 0], 0.03);
  });
}

function fenders(s: Shop) {
  s.both(() => {
    s.slab('paint', [(L + OUT) / 2, FENDER - 0.005, -0.05], [OUT - L, 0.01, 4.5]).slab('paint', [OUT - 0.005, FENDER - 0.035, -0.05], [0.01, 0.07, 4.5]);
    for (const z of [2.0, 1.62, -0.95, -1.4, -1.85]) s.block('paint', [1.34, FENDER + 0.004, z], [0.2, 0.008, 0.022], 'YZz');
    s.guard('paint', [[2.2, FENDER + 0.006], [2.46, FENDER - 0.01], [2.62, FENDER - 0.1], [2.74, FENDER - 0.22]], L + 0.01, OUT + 0.01, 0.055);
    s.guard('paint', [[-2.3, FENDER + 0.006], [-2.44, FENDER - 0.02], [-2.6, FENDER - 0.14]], L + 0.01, OUT + 0.01, 0.055);
    s.leaf('paint', ([[2.1, 1.18], [2.34, 1.16], [noseZ, noseY - 0.01], [2.74, FENDER - 0.22], [2.62, FENDER - 0.1], [2.46, FENDER - 0.01], [2.1, FENDER]] as const).map(([z, y]): V3 => [L + 0.014, y, z]), 0.006);
    for (const z of [2.3, -2.3]) { s.rod('paint', [L + 0.03, FENDER + 0.012, z], [OUT - 0.02, FENDER + 0.012, z], 0.012, 6); for (const x of [1.05, 1.36]) s.block('paint', [x, FENDER + 0.012, z], [0.06, 0.014, 0.12], 'XxYzZ'); }
    for (const z of ROLLERS) s.rod('base', [L, 1.01, z], [1.14, 1.01, z], 0.05, 10).slab('base', [L + 0.02, 1.01, z], [0.05, 0.2, 0.2], 0.015);
    for (const z of [1.66, -1.5]) s.rod('base', [1.03, 1.08, z], [1.03, 0.74, z], 0.055, 12).rod('steel', [1.03, 0.76, z], [1.03, 0.5, z], 0.035, 9).slab('cast', [1.0, 1.08, z], [0.13, 0.1, 0.16], 0.02);
    for (let i = 0; i < 6; i++) s.slab('cast', [0.99, 0.62, 1.435 - i * 0.574 + (i === 5 ? 0 : -0.29)], [0.09, 0.1, 0.08], 0.01).spin('cast', [[0.1, 0], [0.1, 0.05], [0.07, 0.08], [0, 0.08]], 14, [L, 0.45, 1.435 - i * 0.574 + 0.3]);
    s.spin('cast', [[0.14, 0], [0.13, 0.05], [0.09, 0.08], [0.09, 0.14], [0, 0.15]], 18, [L, IDLER.y, IDLER.z]);
  });
}

function engineDeck(s: Shop) {
  const pitch = (z: number) => Math.atan((deckAt(z + 0.05) - deckAt(z - 0.05)) / 0.1);
  s.both(() => {
    s.at([0.48, deckAt(-1.12), -1.12], [-pitch(-1.12), 0, 0], () => {
      s.slab('paint', [0, 0.014, 0], [0.76, 0.03, 0.74], 0.012);
      for (const x of [-0.17, 0.2]) s.at([x, 0.03, 0], () => { s.slab('paint', [0, 0.075, 0], [0.32, 0.03, 0.62], 0.012); for (const [a, b, w, d] of [[0, 0.28, 0.28, 0.03], [0, -0.28, 0.28, 0.03]] as const) s.slab('paint', [a, 0.035, b], [w, 0.06, d]); s.slab('dark', [0, 0.03, 0], [0.26, 0.05, 0.5]); });
      for (const z of [-0.26, 0.26]) s.slab('cast', [0.39, 0.03, z], [0.1, 0.022, 0.08], 0.006).rod('cast', [0.385, 0.042, z - 0.045], [0.385, 0.042, z + 0.045], 0.02, 7);
    });
    s.at([0, 0, 0], () => {
      const x0 = L, x1 = 1.19, z0 = -0.67, z1 = -1.76, h = 1.52;
      s.slab('paint', [x1, (FENDER + h) / 2, (z0 + z1) / 2], [0.012, h - FENDER, z0 - z1]);
      for (const z of [z0, z1]) s.slab('paint', [(x0 + x1) / 2, (FENDER + h) / 2, z], [x1 - x0, h - FENDER, 0.012]);
      s.mesh([(x0 + x1) / 2, h, (z0 + z1) / 2], x1 - x0, z0 - z1, 4, 16, [0, 0, 0], 'steel');
      for (const z of [-1.03, -1.4]) s.slab('paint', [(x0 + x1) / 2, h + 0.012, z], [x1 - x0, 0.012, 0.03]);
    });
    s.at([0.55, deckAt(-2.16), -2.16], [-pitch(-2.1), 0, 0], () => { s.slab('paint', [0, 0.012, 0], [0.42, 0.026, 0.5], 0.012); for (const z of [-0.16, 0.16]) s.rod('cast', [0.21, 0.03, z - 0.045], [0.21, 0.03, z + 0.045], 0.02, 7); });
    s.weld([L, deck, rear], [L, deckAt(-1.6), -1.6], 0.009).weld([L, deckAt(-1.6), -1.6], [L, 1.33, -2.55], 0.009).weld([L, 1.33, -2.552], [L, 0.93, -2.662], 0.01);
    s.eye([0.86, deckAt(-2.42), -2.42], [0, 0.5, 0], 0.04, 0.012);
  });
  s.slab('paint', [0, 1.6, -1.98], [0.34, 0.12, 0.4], [-pitch(-2), 0, 0], 0.012);
}

function rack(s: Shop, wheel: PartGeo) {
  const y = (z: number) => 1.93 + (z + 1.55) * 0.1;
  s.both(() => {
    s.path('paint', [[0.96, y(-1.5), -1.5], [0.96, y(-2.62), -2.62]], 0.016, 6);
    for (const z of [-1.5, -2.05, -2.62]) s.rod('paint', [0.94, deckAt(Math.max(z, -2.5)) - 0.02, Math.max(z, -2.54)], [0.96, y(z), z], 0.014, 6);
    s.at([0.62, deckAt(-2.3) + 0.15, -2.28], [0, 0, HALF], () => { s.at([0, 0, 0], [0.24, 0, 0], () => { for (const [m, g] of wheel) s.add('hull', m, g); }); });
  });
  for (const [z, d] of [[-1.5, 0], [-2.62, 0], [-2.62, -0.2]] as const) s.rod('paint', [-0.96, y(z) + d, z], [0.96, y(z) + d, z], 0.014, 6);
  rolled(s, [0.05, deckAt(-1.62) + 0.2, -1.66], 1.5, 0.11, [0, 0.02, 0], 'tarp', 3);
  tarp(s, [0, deckAt(-2.35) + 0.03, -2.34], [0.44, 0.2, 0.34], [-0.23, 0.05, 0], 'canvas', 2);
}

function tail(s: Shop) {
  const z = (y: number) => -2.55 - ((1.33 - y) * 0.11) / 0.4;
  s.weld([-L, 1.33, -2.552], [L, 1.33, -2.552], 0.011);
  s.at([0.16, 1.14, z(1.14)], [-HALF - 0.27, 0, 0], () => { s.turn('cast', [[0.11, 0], [0.105, 0.02], [0.05, 0.026], [0, 0.03]], 18); for (const x of [-0.13, 0.13]) s.bolt([x, 0.002, 0], [0, 1, 0], 0.018); });
  for (const x of [-0.5, 0.5]) for (const y of [1.18, 1.02]) s.bolt([x, y, z(y)], [0, 0, -1], 0.018);
  s.both(() => {
    s.at([0.56, 0.74, -2.44], () => {
      s.spin('rust', [[0, -0.27], [0.1, -0.26], [0.125, -0.23], [0.125, 0.23], [0.1, 0.26], [0, 0.27]], 18);
      for (const x of [-0.15, 0.15]) s.spin('paint', [[0.127, x - 0.018], [0.133, x], [0.127, x + 0.018]], 16).slab('paint', [x, 0.02, 0.11], [0.04, 0.2, 0.1]);
      s.path('rust', [[-0.2, -0.06, -0.06], [-0.22, -0.1, -0.13], [-0.22, -0.16, -0.19]], 0.034, 8, 0.4, 3).path('rust', [[0.2, 0.05, 0.05], [0.24, 0.14, 0.1], [0.24, 0.24, 0.14]], 0.036, 8, 0.4, 3);
    });
    s.shackle([0.78, 0.6, -2.24], [0, Math.PI, 0], 0.9).slab('cast', [0.78, 0.62, -2.2], [0.12, 0.17, 0.06], 0.01);
  });
  s.slab('cast', [0, 0.72, -2.3], [0.34, 0.16, 0.12], 0.02).slab('cast', [0, 0.765, -2.42], [0.22, 0.03, 0.16], 0.01).slab('cast', [0, 0.675, -2.42], [0.22, 0.03, 0.16], 0.01).rod('steel', [0, 0.63, -2.45], [0, 0.82, -2.45], 0.018, 7);
  s.lathe('hull', 'base', [[0, -0.05], [0.05, -0.045], [0.055, 0], [0.05, 0.01]], [1.2, FENDER + 0.07, -2.22], [0, Math.PI, 0], 12).lathe('hull', 'redlamp', [[0.044, 0.008], [0, 0.018]], [1.2, FENDER + 0.07, -2.22], [0, Math.PI, 0], 12);
  bucket(s, [-0.3, 0.56, -2.56], [0, 0.4, 0], 'dark');
}

function stowage(s: Shop) {
  const f = FENDER + 0.03;
  s.tool('shovel', [1.33, f, -1.05]).tool('axe', [1.33, f, 1.62], [0, Math.PI, 0]).tool('bar', [1.41, f, -1.2]).tool('jack', [-1.32, f - 0.02, -1.98]).tool('cutters', [-1.33, f, -1.1]).tool('sledge', [-1.41, f, -1.35]);
  s.slab('wood', [-1.33, f + 0.07, -0.78], [0.18, 0.15, 0.3], 0.01);
  s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], [1.34, f + 0.05, -1.98], 10);
  clip(s, [1.34, FENDER + 0.002, -1.98], [0, 0, 0], 0.1);
  s.cable([[-1.31, f, 1.5], [-1.36, f, 0.9], [-1.33, f, 0.1], [-1.36, f, -0.5]], 0.014).cable([[1.36, f, 1.05], [1.38, f, 0.4], [1.35, f, -0.4]], 0.014);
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
  const c = crossBars(0.32);
  for (const k of [1, -1]) {
    const n: V3 = [k, -0.135, 0], u: V3 = [0, 0, -k], at = (z: number, y: number): V3 => [k * x(y, 0.026), y, z];
    stamp(s, 'white', c.white, at(-0.45, 1.36), n, u);
    stamp(s, 'black', c.black, at(-0.45, 1.36), n, u);
    stamp(s, 'white', digits('214', 0.27), at(0.54, 1.38), n, u);
  }
  stamp(s, 'white', c.white, [-0.72, 1.13, -2.612], [0, 0.27, -1], [-1, 0, 0]);
  stamp(s, 'black', c.black, [-0.72, 1.13, -2.612], [0, 0.27, -1], [-1, 0, 0]);
}

function gun(s: Shop, muzzle: number) {
  const rings = STUG_SHIELD.map(stugShieldRing).map((r) => [...r].reverse());
  s.into('gun', () => {
    s.add('gun', 'cast', castSkin([rings[0].map((p): V3 => [p[0] * 0.9, p[1] * 0.9, p[2] - 0.02]), ...rings], 3, 2));
    s.lathe('gun', 'cast', [[0.12, 1.17], [0.105, 1.215], [0.085, 1.23], [0.07, 1.232]], 22);
    s.lathe('gun', 'dark', [[0.022, 0.62], [0, 0.62]], [0.14, 0.24, 0.02], [-0.35, 0, 0], 10);
    s.eye([0, 0.37, 0.4], [0, HALF, 0], 0.045, 0.014);
    s.both(() => { s.stud([0.32, 0.1, 0.29], [1, 0, 0], 0.02, 0.012, 'cast'); });
    s.slab('dark', [0, 0.06, -0.02], [0.5, 0.5, 0.1], 0.02);
  });
  s.lathe('barrel', 'paint', [[0.07, 1.18], [0.07, 1.6], [0.067, 1.65], [0.06, muzzle - 0.43], [0.06, muzzle - 0.38]], 22);
  brake(s, muzzle, 0.092, 0.0375, 0.4);
}

const roadWheel = () => part((s) => {
  for (const [m, g] of twinWheel(WHEEL, 0.095, 0.09, { hub: 0.085, tyre: 0.055, bolts: 6, cap: 0.05, seg: 24 })) s.add('hull', m, g);
  s.spokes(8, () => { s.add('hull', 'dark', new THREE.CircleGeometry(0.022, 7).rotateY(HALF), xf([0.103, 0.148, 0], [0, 0, 0])); });
});
const idler = (r: number) => part((s) => {
  for (const k of [1, -1]) s.spin('steel', k > 0 ? [[r - 0.03, 0.05], [r, 0.056], [r, 0.108], [r - 0.012, 0.116], [r - 0.034, 0.1], [r - 0.03, 0.05]] : [[r - 0.03, -0.1], [r - 0.012, -0.116], [r, -0.108], [r, -0.056], [r - 0.03, -0.05]], 22);
  s.spin('base', [[r - 0.03, 0.05], [r - 0.052, 0], [r - 0.03, -0.05]], 22).spin('base', [[r - 0.03, -0.09], [r - 0.045, 0], [r - 0.03, 0.09]], 22);
  s.spokes(8, () => { s.slab('base', [0.045, r * 0.55, 0], [0.05, r * 0.75, 0.045], [0, 0, 0.09]).block('base', [0.075, r * 0.42, 0], [0.03, r * 0.4, 0.1], 'XZz'); });
  s.spin('base', [[0.1, -0.08], [0.105, 0.05], [0.09, 0.11], [0.06, 0.13], [0, 0.135]], 16);
  s.spokes(6, () => { s.stud([0.118, 0.07, 0], [1, 0, 0], 0.013, 0.014, 'base'); });
});
const roller = (r: number) => part((s) => {
  for (const [m, g] of twinWheel(r, 0.075, 0.08, { hub: 0.055, tyre: 0.035, bolts: 0, cap: 0.03, seg: 20 })) s.add('hull', m, g);
  s.spokes(6, () => { s.add('hull', 'dark', new THREE.CircleGeometry(0.014, 6).rotateY(HALF), xf([0.082, 0.088, 0])); });
});

const running = (wheel: PartGeo): RunningGear => ({
  roadWheels: row(6, 1.435, 0.574, 0.322, WHEEL), wheelGeo: wheel,
  rollers: ROLLERS.map((z) => ({ y: 1.01, z, r: 0.155 })), rollerGeo: roller(0.155),
  arms: [{ spots: row(6, 1.435, 0.574, 0.322, WHEEL, -0.19), geo: swingArm([0.13, 0.3], 0.08, 0.085, 0.06), from: [0.13, 0.3] }],
  sprocket: DRIVE, sprocketGeo: sprocket({ r: 0.364, tip: 0.431, n: 21, x: 0.155, w: 0.035, hub: 0.14, spokes: 6, bolts: 12, cap: 0.05, out: 0.18 }),
  idler: IDLER, idlerGeo: idler(IDLER.r),
  linkGeo: steelLink(LINK), linkPitch: LINK.pitch, linkOffset: 0.026, sag: 0.04,
});

export function buildStuG3G(def: GroundDef): VehicleModel {
  const s = new Shop(), wheel = roadWheel(), muzzle = def.gun.barrelLength, [px, py, pz] = def.turret.pivot;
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
    groups: s.build(), running: running(wheel),
    stains: [[px, py, pz + muzzle - 0.1, 0.32], [0.34, 0.62, -2.6, 0.3], [-0.34, 0.62, -2.6, 0.3], [0.3, 1.6, -1.2, -0.3]],
  };
}
