import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { JP, PANTHER_MANTLET, PANTHER_TURRET, PZ5, pz5Glacis, pz5HalfW } from '../../../../content/ww2/germany/panther.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { RunningGear, Stain, VehicleModel, WheelSpot } from '../../kit.ts';
import { brake, cupola, kugelblende, linkRack, mg34Barrel, notek, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { dishWheel, innerDisc, spareLink, sprocket, steelLink, swingArm, twinWheel, type LinkOptions } from '../running.ts';
import { castSkin, shieldSkin, Shop } from '../shop.ts';
import { bucket, rolled, ropeCoil, tarp } from '../stow.ts';

const LINK: LinkOptions = { w: 0.66, pitch: 0.15, horns: [0.12, -0.12], hornH: 0.08, bars: 'chevron', windows: [0.2, -0.2] };
const SPARE: LinkOptions = { w: 0.62, pitch: 0.15, horns: [0.12, -0.12], hornH: 0.06, bars: 'chevron', spare: true };
const GLACIS = 0.611, WALL = -1.065, REAR = -2.0944;
const rearZ = (y: number) => PZ5.rearZ + (PZ5.deck - y) * 0.57735;

function chassis(s: Shop, mgY: number) {
  const { deck, floorY, nose, noseZ, tub } = PZ5;
  s.weld([-pz5HalfW(floorY), floorY, pz5Glacis(floorY) + 0.004], [-tub, floorY, pz5Glacis(floorY) + 0.004], 0.012).weld([tub, floorY, pz5Glacis(floorY) + 0.004], [pz5HalfW(floorY), floorY, pz5Glacis(floorY) + 0.004], 0.012).weld([-tub, nose, noseZ + 0.004], [tub, nose, noseZ + 0.004], 0.015);
  const mz = pz5Glacis(mgY);
  kugelblende(s, [-0.6, mgY, mz], GLACIS, 0.155);
  mg34Barrel(s, [-0.6, mgY + 0.1, mz + 0.1], [0, 0.03, 1], 0.36);

  s.both((k) => {
    s.extrude('hull', 'paint', [[2.6, 0.62], [3.1, 0.84], [3.36, 0.9], [3.42, 1.0], [3.3, 1.08], [3.0, 1.14], [2.6, 1.14]], 0.05, [0.945, 0, 0], [0, Math.PI / 2, 0], 0.006);
    s.shackle([0.97, 0.99, 3.31], [0, Math.PI / 2, 0], 1);
    const arch: [number, number][] = [[2.86, 1.186], [3.12, 1.176], [3.34, 1.115], [3.48, 0.99], [3.525, 0.86]];
    s.guard('paint', arch, 0.99, 1.755, 0.05).path('paint', [[1.0, 1.186, 3.14], [1.4, 1.19, 3.14], [1.74, 1.186, 3.14]], 0.011, 5).handle([1.26, 1.165, 3.22], [1.48, 1.165, 3.22], [0, 1, 0.2], 0.04);
    for (const x of [1.12, 1.62]) s.block('paint', [x, 1.186, 3.0], [0.04, 0.012, 0.26], 'XxYz');
    for (let i = 0; i < 6; i++) {
      const z = 2.075 - i * 0.85, lean = 0.02 * Math.sin(i * 2.7 + k);
      s.slab('paint', [1.68, 1.015, z], [0.008, 0.31, 0.835], [0, 0, lean + 0.02], 0).bolts([1.686, 1.13, z + 0.32], [1.686, 1.13, z - 0.32], 3, [1, 0, 0], 0.014);
      s.slab('paint', [1.64, 1.165, z], [0.09, 0.01, 0.835]);
    }
    s.guard('paint', [[-2.6, 1.172], [-2.95, 1.16], [-3.14, 1.1], [-3.24, 0.99], [-3.26, 0.9]], 1.0, 1.735, 0.05);
    s.weld([pz5HalfW(floorY), floorY, pz5Glacis(floorY)], [pz5HalfW(floorY), floorY, rearZ(floorY)], 0.01).weld([pz5HalfW(floorY), floorY, rearZ(floorY) - 0.004], [pz5HalfW(deck), deck, PZ5.rearZ - 0.004], 0.013);
    s.spin('cast', [[0.35, 0], [0.34, 0.1], [0.26, 0.18], [0.12, 0.2], [0, 0.2]], 24, [0.93, 0.71, 2.68]);
    s.spin('rubber', [[0.1, 0.05], [0.12, 0.06], [0.12, 0.3], [0.1, 0.31], [0, 0.31]], 18, [0.95, 0.9, 1.98]);
  });

  s.both(() => {
    s.at([0.84, deck, -1.98], () => {
      s.fan([0, 0.0, 0], 0.27, 10);
      for (const z of [0.6, -0.62]) {
        s.slab('paint', [0, 0.004, z], [0.68, 0.024, 0.46], 0.008).at([0, 0.018, z], () => { s.louvres([0, 0, 0], 0.56, 0.34, 6, [0, 0, 0], 'paint', 0.4); });
        s.mesh([0, 0.055, z], 0.56, 0.34, 14, 9);
        for (const x of [-0.31, 0.31]) s.bolts([x, 0.016, z - 0.17], [x, 0.016, z + 0.17], 3, [0, 1, 0], 0.012);
      }
    });
    s.turn('cast', [[0.075, 0], [0.075, 0.035], [0.055, 0.05], [0, 0.055]], 14, [0.3, deck, -2.95]);
  });
  s.at([0, deck, -1.92], () => {
    s.slab('paint', [0, 0.008, 0], [0.86, 0.03, 1.36], 0.01);
    s.bolts([-0.39, 0.022, 0.63], [0.39, 0.022, 0.63], 6, [0, 1, 0]).bolts([-0.39, 0.022, -0.63], [0.39, 0.022, -0.63], 6, [0, 1, 0]).bolts([-0.39, 0.022, -0.4], [-0.39, 0.022, 0.4], 5, [0, 1, 0]).bolts([0.39, 0.022, -0.4], [0.39, 0.022, 0.4], 5, [0, 1, 0]);
    for (const x of [-0.2, 0.2]) s.turn('cast', [[0.115, 0.02], [0.115, 0.06], [0.09, 0.085], [0, 0.09]], 18, [x, 0, 0.32]);
    s.handle([-0.25, 0.022, -0.2], [-0.05, 0.022, -0.2], [0, 1, 0], 0.035).handle([0.05, 0.022, -0.2], [0.25, 0.022, -0.2], [0, 1, 0], 0.035);
  });

  s.at([0, 1.5, rearZ(1.5)], [REAR, 0, 0], () => {
    s.both(() => {
      s.slab('paint', [0.88, 0.14, -0.04], [0.52, 0.28, 0.5], 0.025).slab('paint', [0.88, 0.285, -0.04], [0.44, 0.014, 0.42], 0.006);
      for (const x of [0.76, 1.0]) s.slab('dark', [x, 0.2, 0.215], [0.03, 0.09, 0.02]);
      s.slab('cast', [0.24, 0.05, -0.08], [0.24, 0.12, 0.3], 0.03);
    });
    s.turn('cast', [[0.22, 0], [0.215, 0.03], [0.18, 0.045], [0, 0.05]], 24, [0, 0, -0.42]);
    for (let i = 0; i < 8; i++) s.bolt([Math.cos(i * 0.785) * 0.185, 0.04, Math.sin(i * 0.785) * 0.185 - 0.42], [0, 1, 0], 0.014);
    s.bolts([-1.1, 0.002, 0.3], [1.1, 0.002, 0.3], 9, [0, 1, 0], 0.012);
  });
  s.both((k) => {
    s.path('rust', [[0.24, 1.36, -3.06], [0.24, 1.4, -3.19], [0.24, 1.5, -3.27], [0.24, 1.72, -3.31], [0.24, 1.96, -3.33]], 0.058, 12, 0.4);
    s.lathe('hull', 'dark', [[0.05, 0], [0.05, 0.02], [0, 0.02]], [0.24, 1.945, -3.329], [-Math.PI / 2, 0, 0], 12);
    for (const y of [1.55, 1.78]) s.rod('paint', [0.24, y, -3.28], [0.24, y + 0.02, -3.283], 0.066, 12);
    s.extrude('hull', 'paint', [[-2.5, 0.62], [-2.78, 0.7], [-2.92, 0.82], [-2.9, 0.98], [-2.7, 1.06], [-2.5, 1.06]], 0.05, [0.945, 0, 0], [0, Math.PI / 2, 0], 0.006);
    s.shackle([0.97, 0.86, -2.84], [0, -Math.PI / 2, 0], 1);
    if (k > 0) s.at([0.6, 1.1, rearZ(1.1) - 0.09], [0, Math.PI, 0], () => { s.lamp([0, 0, 0], 0.045, [0, 0, 0], 'dark', true); });
  });
  s.at([0, 0.83, rearZ(0.83) - 0.1], [0, Math.PI / 2, 0], () => { s.tool('jack', [0, 0, 0]); });
  notek(s, [1.05, floorY + 0.21, 2.96]);
  s.path('dark', [[1.05, 1.24, 2.95], [1.08, 1.2, 2.84], [0.99, 1.19, 2.76]], 0.008, 5);
  bucket(s, [-0.62, 0.72, rearZ(0.72) - 0.17], [0, 0.4, 0], 'dark');
  tarp(s, [0.02, deck + 0.022, -2.78], [0.66, 0.15, 0.3], [0, 0.03, 0], 'canvas');
}

function sideStowage(s: Shop, zRear: number) {
  const wall = (y: number) => pz5HalfW(y);
  s.at([wall(1.5), 1.5, 0], [0, 0, WALL], () => {
    s.at([-0.13, 0.07, zRear + 0.62], () => {
      s.lathe('hull', 'paint', [[0, -1.0], [0.08, -1.0], [0.085, -0.98], [0.085, -0.92], [0.075, -0.91], [0.075, 0.91], [0.085, 0.92], [0.085, 0.98], [0.08, 1.0], [0, 1.0]], 16);
      for (const z of [-0.6, 0, 0.6]) s.slab('paint', [0, -0.03, z], [0.19, 0.08, 0.035]);
    });
    s.cable([[0.16, 0.03, 1.2], [0.2, 0.035, 0.4], [0.14, 0.035, -0.5], [0.2, 0.03, -1.4]], 0.015);
    s.tool('shovel', [0.05, 0.035, 0.75]).tool('sledge', [-0.06, 0.035, 0.95]);
  });
  linkRack(s, [wall(1.5), 1.5, -2.35], [0, 0, WALL], 4, 0.165, () => { spareLink(s, { ...SPARE, w: 0.52 }); });
  s.at([0, 0, 0], () => {
    s.at([-wall(1.5), 1.5, 0], [0, 0, -WALL], () => {
      s.tool('axe', [-0.1, 0.035, 1.0]).tool('cutters', [0.05, 0.035, 0.95]).tool('bar', [0.16, 0.03, 0.3]).tool('shovel', [0, 0.035, 0.1]);
      s.slab('wood', [-0.02, 0.075, -0.85], [0.3, 0.13, 0.36], 0.012).slab('dark', [-0.02, 0.09, -0.95], [0.32, 0.12, 0.03]).slab('dark', [-0.02, 0.09, -0.75], [0.32, 0.12, 0.03]);
      s.cable([[-0.2, 0.03, 1.4], [-0.24, 0.035, 0.4], [-0.2, 0.035, -0.5], [-0.24, 0.03, -1.3]], 0.015);
    });
    linkRack(s, [-wall(1.5), 1.5, -2.35], [0, 0, -WALL], 4, 0.165, () => { spareLink(s, { ...SPARE, w: 0.52 }); });
  });
}

const exhausts: Stain[] = [[0.24, 1.9, -3.33, 0.4], [-0.24, 1.9, -3.33, 0.4]];
function running(): RunningGear {
  const y = 0.482, r = 0.43, z = (i: number) => 1.96 - i * 0.56;
  const spots = (from: number, dx: number): WheelSpot[] => [0, 2, 4, 6].map((i) => ({ y, z: z(i + from), r, dx }));
  return {
    roadWheels: [...spots(0, 0.215), ...spots(1, 0.095)],
    extra: [{ spots: [...spots(0, -0.215), ...spots(1, -0.095)], geo: innerDisc(r, 0.075), sprung: true }],
    wheelGeo: dishWheel(r, 0.09, { cone: 0.045, hub: 0.1, bolts: 24, tyre: 0.055, hubLen: 0.085, seg: 24 }),
    sprocket: { y: 0.71, z: 2.68, r: 0.385 }, sprocketGeo: sprocket({ r: 0.365, tip: 0.43, n: 17, x: 0.235, w: 0.045, hub: 0.17, holes: 8, bolts: 16, cap: 0.07, out: 0.27 }),
    idler: { y: 0.6, z: -2.62, r: 0.3 }, idlerGeo: twinWheel(0.3, 0.11, 0.22, { hub: 0.09, tyre: 0, bolts: 8, ribs: 7, cap: 0.05, seg: 24 }),
    arms: [{ spots: Array.from({ length: 8 }, (_, i) => ({ y, z: z(i), r, dx: -0.31 })), geo: swingArm([0.15, -0.3]), from: [0.15, -0.3] }],
    linkGeo: steelLink(LINK), linkPitch: 0.15, linkOffset: 0.026, sag: 0.07,
  };
}

function pantherHull(s: Shop): void {
  const { deck } = PZ5;
  chassis(s, 1.53);
  sideStowage(s, -0.5);
  s.both(() => {
    s.at([0.58, deck, 1.72], () => {
      s.slab('paint', [0, 0.012, 0], [0.54, 0.026, 0.52], 0.012).slab('paint', [0.2, 0.035, -0.06], [0.07, 0.03, 0.2], 0.01);
      s.turn('paint', [[0.06, 0], [0.06, 0.06], [0, 0.066]], 12, [0.27, 0, -0.18]).handle([-0.14, 0.025, -0.08], [0.02, 0.025, -0.08], [0, 1, 0], 0.03);
      s.scope([-0.04, 0.022, 0.17], 0, [0.19, 0.075, 0.13], 'cast');
    });
    s.weld([pz5HalfW(deck), deck, pz5Glacis(deck)], [pz5HalfW(deck), deck, PZ5.rearZ], 0.011).weld([pz5HalfW(1.17), 1.17, pz5Glacis(1.17)], [pz5HalfW(deck), deck, pz5Glacis(deck)], 0.014);
  });
  s.weld([-1.25, deck, 2.052], [1.25, deck, 2.052], 0.013);
  s.turn('cast', [[0.13, 0], [0.13, 0.04], [0.1, 0.06], [0, 0.066]], 18, [0, deck, 1.42]);
  s.at([0, deck, 1.86], () => {
    s.slab('paint', [0, 0.012, 0], [0.4, 0.024, 0.1]);
    for (const x of [-0.13, 0.13]) s.rod('paint', [x, 0.03, 0], [x * 0.6, 0.045, -0.3], 0.018, 6);
    s.add('hull', 'paint', shieldArc(), undefined);
  });
}
const shieldArc = () => castSkin([0.02, 0.06].map((y): V3[] => Array.from({ length: 12 }, (_, i): V3 => [Math.sin((i / 12) * Math.PI * 2) * 0.11, y, -0.33 + Math.cos((i / 12) * Math.PI * 2) * 0.05])), 1, 1);

function pantherTurret(s: Shop) {
  const rings = PANTHER_TURRET.map(ringOf), skin = castSkin(rings, 1, 1), lo = rings[0], hi = rings[1], n = lo.length;
  for (let i = 0; i < n; i++) s.weld(lo[i], hi[i], 0.013).weld(hi[i], hi[(i + 1) % n], 0.011);
  s.turn('steel', [[0.84, -0.004], [0.84, 0.05]], 36);
  cupola(s, [0.33, 0.785, -0.42], 0.345, 0.22);
  s.at([-0.36, 0.79, -0.42], () => {
    s.turn('paint', [[0.24, 0], [0.24, 0.022], [0.225, 0.034], [0, 0.04]], 24).rod('paint', [-0.08, 0.02, -0.25], [0.08, 0.02, -0.25], 0.022, 7).handle([-0.07, 0.035, 0.06], [0.07, 0.035, 0.06], [0, 1, 0], 0.03);
  });
  s.scope([-0.32, 0.785, 0.24], 0, [0.2, 0.08, 0.15], 'cast');
  s.turn('cast', [[0.13, 0], [0.13, 0.035], [0.1, 0.06], [0, 0.066]], 18, [0.02, 0.795, 0.28]);
  s.turn('paint', [[0.055, 0], [0.055, 0.07], [0.04, 0.075], [0.04, 0.05], [0, 0.05]], 12, [-0.55, 0.77, 0.02]);
  s.both(() => {
    s.at([0.6, 0.8, 0.44], () => { s.eye([0, 0.01, 0], [0, 0, 0], 0.05, 0.016); });
    s.at([0.42, 0.8, -0.86], () => { s.eye([0, 0.01, 0], [0, 0, 0], 0.05, 0.016); });
    linkRack(s, [0.92, 0.37, -0.12], [0, 0, -1.134], 3, 0.165, () => { spareLink(s, { ...SPARE, w: 0.5 }); });
  });
  s.at([0, 0.4, -1.085], [-Math.PI / 2 - 0.43, 0, 0], () => {
    s.turn('cast', [[0.27, 0], [0.265, 0.03], [0.24, 0.045], [0, 0.05]], 28).rod('cast', [-0.27, 0.02, -0.06], [-0.27, 0.02, 0.06], 0.03, 8).rod('cast', [-0.27, 0.02, -0.14], [-0.27, 0.02, -0.08], 0.024, 8).handle([-0.05, 0.045, 0.1], [0.12, 0.045, 0.1], [0, 1, 0], 0.035);
  });
  for (const k of [1, -1]) {
    stamp(s, 'red', digits('421', 0.2), [k * 0.78, 0.42, -0.77], [k, 0.4, -0.3], [-0.3, 0, -k], skin, 0.006);
    const c = crossBars(0.26), at: V3 = [k * 0.95, 0.4, 0.42];
    stamp(s, 'white', c.white, at, [k, 0.4, 0.18], [0.18, 0, -k], skin, 0.006);
    stamp(s, 'black', c.black, at, [k, 0.4, 0.18], [0.18, 0, -k], skin, 0.006);
  }
}

function pantherGun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(PANTHER_MANTLET, 0.88, 0.06, 24, 22, -0.03));
    s.lathe('gun', 'cast', [[0.25, 0.3], [0.235, 0.4], [0.18, 0.45], [0.165, 0.5], [0.16, 0.66], [0.145, 0.68], [0.1, 0.685]], 28);
    s.lathe('gun', 'cast', [[0.05, 0.3], [0.048, 0.39], [0.026, 0.4], [0.024, 0.37], [0, 0.37]], [0.36, 0.05, 0], 12);
    s.lathe('gun', 'cast', [[0.06, 0.3], [0.056, 0.39], [0.028, 0.4]], [-0.36, 0.05, 0], 14);
    mg34Barrel(s, [-0.36, 0.05, 0.36], [0, 0, 1], 0.16);
    s.both(() => { s.eye([0.55, 0.32, 0.18], [0, 0, 0], 0.04, 0.013); });
  });
  s.lathe('barrel', 'paint', [[0.1, 0.6], [0.105, 1.45], [0.095, 1.5], [0.068, muzzle - 0.42], [0.068, muzzle - 0.36]], 26);
  brake(s, muzzle, 0.088, 0.0375, 0.38);
}

export function buildPanther(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates, paste);
  pantherHull(s);
  s.whip([0.98, PZ5.deck, -2.98], 1.9, 0.1);
  ropeCoil(s, [-0.72, PZ5.deck + 0.06, -2.96], 0.15);
  s.into('turret', () => { pantherTurret(s); });
  pantherGun(s, def.gun.barrelLength);
  return { groups: s.build(), running: running(), stains: [...exhausts, [0, 2.18, 5.1, 0.3], [-0.3, 1.8, -2.4, -0.3]] };
}

function casemate(s: Shop): void {
  const { roof, rearBottom, rearTop, gunY, gunZ } = JP, w = pz5HalfW(roof), glz = pz5Glacis(roof);
  chassis(s, 1.56);
  s.both(() => {
    s.weld([pz5HalfW(1.17), 1.17, pz5Glacis(1.17)], [w, roof, glz], 0.015).weld([w, roof, glz], [w, roof, rearTop], 0.012).weld([w, roof, rearTop], [pz5HalfW(PZ5.deck), PZ5.deck, rearBottom], 0.013);
    s.weld([pz5HalfW(PZ5.deck), PZ5.deck, rearBottom], [pz5HalfW(PZ5.deck), PZ5.deck, PZ5.rearZ], 0.011);
  });
  s.weld([-w, roof, glz], [w, roof, glz], 0.013).weld([-1.24, PZ5.deck, rearBottom], [1.24, PZ5.deck, rearBottom], 0.013);

  s.at([0, 1.9, pz5Glacis(1.9)], [GLACIS, 0, 0], () => {
    s.slab('cast', [0, 0.035, 0], [0.96, 0.09, 0.94], 0.03);
    s.bolts([-0.42, 0.08, 0.4], [0.42, 0.08, 0.4], 5, [0, 1, 0], 0.026, 0.02).bolts([-0.42, 0.08, -0.4], [0.42, 0.08, -0.4], 5, [0, 1, 0], 0.026, 0.02);
    for (const x of [-0.42, 0.42]) s.bolts([x, 0.08, -0.2], [x, 0.08, 0.2], 3, [0, 1, 0], 0.026, 0.02);
  });
  s.lathe('hull', 'cast', [[0.42, -0.25], [0.41, 0.2], [0.385, 0.3], [0.35, 0.33], [0.3, 0.3]], [0, gunY, gunZ + 0.26], 30);
  s.at([0.64, 1.79, pz5Glacis(1.79)], () => { s.slab('cast', [0, 0.03, 0.0], [0.32, 0.12, 0.18], [0.1, 0, 0], 0.03).slab('lens', [0, 0.0, 0.092], [0.2, 0.05, 0.012], [0.1, 0, 0]).slab('paint', [0, 0.095, 0.06], [0.34, 0.01, 0.17], [0.15, 0, 0]); });

  s.at([0, roof, 0], () => {
    for (const k of [1, -1]) s.at([k * 0.47, 0, -0.2], () => {
      s.slab('paint', [0, 0.012, 0], [0.56, 0.026, 0.54], 0.012);
      s.turn('paint', [[0.2, 0.022], [0.2, 0.04], [0.18, 0.05], [0, 0.054]], 22);
      s.scope([0, 0.045, 0.09], k > 0 ? 0.5 : 0, [0.18, 0.075, 0.13], 'cast').handle([-0.08, 0.05, -0.1], [0.08, 0.05, -0.1], [0, 1, 0], 0.03);
      for (const z of [-0.14, 0.14]) s.rod('paint', [k * 0.29, 0.024, z - 0.05], [k * 0.29, 0.024, z + 0.05], 0.022, 7);
    });
    s.at([0.52, 0, 0.62], () => {
      s.path('dark', Array.from({ length: 7 }, (_, i): V3 => [Math.sin((i - 3) * 0.16) * 0.55, 0.008, Math.cos((i - 3) * 0.16) * 0.55 - 0.5]), 0.028, 5);
      s.slab('cast', [0, 0.09, 0.05], [0.12, 0.17, 0.12], 0.02).slab('lens', [0, 0.12, 0.112], [0.075, 0.06, 0.008]);
    });
    s.turn('cast', [[0.16, 0], [0.16, 0.035], [0.13, 0.065], [0, 0.072]], 22, [0, 0, 0.18]);
    s.scope([-0.62, 0.0, 0.52], -0.5, [0.2, 0.08, 0.14], 'cast').scope([0.72, 0, 0.1], 1.4, [0.2, 0.08, 0.14], 'cast');
    s.turn('paint', [[0.06, 0], [0.06, 0.06], [0.04, 0.065], [0.04, 0.045], [0, 0.045]], 12, [-0.08, 0, -0.42]);
    s.both(() => { s.eye([0.78, 0.0, 0.95], [0, 0.6, 0], 0.05, 0.016).eye([0.78, 0, -0.52], [0, -0.6, 0], 0.05, 0.016); });
    s.bolts([-0.8, 0.002, 1.05], [0.8, 0.002, 1.05], 9, [0, 1, 0], 0.013);
  });
  const ry = 2.1, rz = rearBottom + ((ry - PZ5.deck) / (roof - PZ5.deck)) * (rearTop - rearBottom);
  s.at([0, ry, rz], [-Math.PI / 2 + Math.atan2(rearTop - rearBottom, roof - PZ5.deck), 0, 0], () => {
    s.turn('cast', [[0.25, 0], [0.245, 0.03], [0.22, 0.045], [0, 0.05]], 26).rod('cast', [-0.26, 0.02, -0.07], [-0.26, 0.02, 0.07], 0.03, 8).handle([-0.02, 0.045, -0.08], [-0.02, 0.045, 0.08], [0, 1, 0], 0.035);
    for (const x of [0.52, -0.52]) s.turn('paint', [[0.06, 0], [0.055, 0.025], [0, 0.03]], 12, [x, 0, 0.02]);
  });
  s.whip([-1.08, PZ5.deck, -3.03], 1.7, 0.1);
  s.at([0, 0, 0], () => { sideStowage(s, -1.5); });
  const side = [[[1.6, 1.17, 1.9], [1.6, 1.17, -1.05], [0, 1.17, -1.05]], [[w, roof, 1.1], [w, roof, -1.05], [0, roof, -1.05]]] as V3[][];
  for (const k of [1, -1]) {
    const c = crossBars(0.26), n: V3 = [k, 0.554, 0], u: V3 = [0, 0, -k], at: V3 = [k * pz5HalfW(2.08), 2.08, -0.21];
    s.at([0, 0, 0], () => {
      const g = castSkin(k > 0 ? side : side.map((r) => r.map(([x, y, z]): V3 => [-x, y, z]).reverse()), 1, 1);
      stamp(s, 'white', c.white, at, n, u, g, 0.006);
      stamp(s, 'black', c.black, at, n, u, g, 0.006);
      stamp(s, 'white', digits('314', 0.24), [k * pz5HalfW(2.08), 2.08, -0.6], n, u, g, 0.006);
    });
  }
}

export function buildJagdpanther(def: GroundDef): VehicleModel {
  const s = new Shop(), muzzle = def.gun.barrelLength;
  s.plates(def.plates, paste);
  casemate(s);
  rolled(s, [0, PZ5.deck + 0.1, -1.24], 1.5, 0.095, [0, 0, 0], 'tarp', 3);
  rolled(s, [0.4, JP.roof + 0.1, -0.78], 0.95, 0.1, [0, 0.05, 0], 'net', 2);
  s.into('gun', () => {
    s.lathe('gun', 'cast', [[0.335, 0.3], [0.335, 0.5], [0.325, 0.62], [0.3, 0.72], [0.255, 0.8], [0.215, 0.85], [0.2, 0.9], [0.195, 1.02], [0.18, 1.04], [0.11, 1.045]], 32);
    s.slab('cast', [0, 0.02, 0.5], [0.5, 0.56, 0.36], 0.09);
    s.eye([0, 0.33, 0.5], [0, 0, 0], 0.045, 0.014);
  });
  s.lathe('barrel', 'paint', [[0.115, 0.95], [0.118, 2.15], [0.108, 2.2], [0.1, 2.24], [0.078, muzzle - 0.48], [0.078, muzzle - 0.42]], 28);
  s.lathe('barrel', 'paint', [[0.1, 2.24], [0.108, 2.25], [0.108, 2.34], [0.098, 2.35]], 28);
  brake(s, muzzle, 0.1, 0.044, 0.44);
  return { groups: s.build(), running: running(), stains: [...exhausts, [0, JP.gunY, JP.gunZ + muzzle, 0.34], [-0.3, 1.8, -2.4, -0.3]] };
}
