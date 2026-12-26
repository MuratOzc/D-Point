import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { LA7_LINES as L } from '../../../../content/ww2/ussr/la7.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays, wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { hands, pane, reflector, sill, tub } from '../../air/cockpit.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { type Dial, type Readings, RU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const WHITE: Style = { color: 0xd6d5cd }, GREY = 0x5f6d74, BAY = 0x7f8f95, TOP: Style = { color: 0x59676e }, STEEL = c(0x9a9c99, 0.5), HUB: V3 = [0, 0, 2.365], TAU = Math.PI * 2;
const glass = body([[-0.33, 0.446, 0.21, 0.19, 0.1, 2.2], [-0.5, 0.446, 0.29, 0.34, 0.1, 2.4], [-0.68, 0.446, 0.34, 0.455, 0.1, 2.7], [-0.85, 0.446, 0.365, 0.465, 0.1, 2.8], [-1.45, 0.446, 0.365, 0.462, 0.1, 2.7], [-1.85, 0.446, 0.345, 0.43, 0.1, 2.4], [-2.2, 0.446, 0.27, 0.355, 0.1, 2.1], [-2.42, 0.446, 0.16, 0.27, 0.1, 2]]);
const FRAMES: CanopySpec = { bows: [[-0.82, 0.045], [-1.45, 0.045], [-1.93, 0.03], [-0.36, 0.04]], rails: [[0.62, 0.032, -0.8, -0.36], [0.56, 0.028, -1.43, -0.84]], sill: 0.055 };
const spinner: [number, number][] = [[0, 0.41], [0.022, 0.405], [0.026, 0.375], [0.07, 0.345], [0.14, 0.26], [0.205, 0.14], [0.25, 0.01], [0.275, -0.09], [0.273, -0.12]];
const WING = [...wing([[0, -0.44, 0.9, 2.66, 0.155, 1.5]]), ...roundTip(L.wing, 2, 0.35, 0.62)];
const RED = '#d0402f', REVS: Dial['face']['scale'] = [[0, -150], [3000, 150]];
const RPM: Dial = { face: { ...RU.rpm.face, scale: REVS, arcs: [[2485, 2515, RED]] }, hands: [{ of: (r: Readings) => r.rpm * 2500, scale: REVS, shape: 'long' }] };
const HEAD: Dial = { face: { ...RU.coolant.face, title: 'ЦИЛИНДРЫ', scale: [[0, -140], [350, 140]], major: 50, minor: 10, arcs: [[215, 220, RED]] }, hands: [{ of: (r: Readings) => 40 + r.heat * 165, scale: [[0, -140], [350, 140]], shape: 'long' }] };

function airframe(b: AirBuilder, top: V3, axis: V3, angle: number) {
  const tail = bodyBays(b, L.fuselage, [{ at: [-4.86, -4.28], over: [2.72, 3], open: -1.4 }, { at: [-4.86, -4.28], over: [3, 3.28], open: 1.4 }], BAY);
  b.loft(L.fuselage, { surf: 'fuselage', seg: 14, ...tail.skin, cuts: [-0.42, -1.95, ...tail.skin.cuts!], skip: (z, s) => z < -0.42 && z > -1.95 && s > 0.5 && s < 1.5 });
  tail.close();
  b.loft(L.scoop, { surf: 'scoop', seg: 9 });
  b.both(() => {
    const carried = { pivot: top, axis }, main = wingBays(b, WING, [
      { at: [0.86, 1.6], over: [0.13, 0.3], open: -angle, from: 0.15, to: 0.9, carried, depth: 0.12 },
      { at: [0.3, 0.86], over: [0.07, 0.36], open: -1.5, depth: 0.14 },
    ], BAY);
    b.wing(WING, { surf: 'wing', ...main.skin, controls: [{ name: 'flap', from: 0.74, to: 3.02, hinge: 0.78, gain: -0.9 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.08, to: 4.34, hinge: 0.76, gain: -0.32 }] });
    main.close();
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.7), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 1.36, hinge: 0.58, gain: 0.4 }] });
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: -0.03, to: 1.37, hinge: 0.6, gain: 0.45 }] });
}
function engine(b: AirBuilder): void {
  duct(b, L.fuselage, 2.25, 0.3, { shrink: 0.94, lipR: 0.02 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, at = (r: number, d: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
    b.slab([at(0.24, -0.14, 2.17), at(0.41, -0.14, 2.17), at(0.41, 0.16, 2.14), at(0.24, 0.16, 2.14)], 0.006, c(0x6f7474, 0.5));
  }
  b.cyl(c(0x33373a), [0, 0, 2.16], 0.25, 0.25, 0.2, 24);
  propeller(b, HUB, { r: 1.55, blades: 3, chord: 0.35, root: 0.25, twist: [55, 22], blade: 0x1b1d1c, tip: 0xc9a12c, spinner, spinStyle: WHITE });
  for (const z of [1.8, 1.05]) b.bow(L.fuselage, z, 0.045, { ...STEEL, range: [0, 4], out: 0.006, depth: 0.004, seg: 12 });
  const blast = body([[2.17, 0.5, 0.025, 0.03, 0.03], [2.05, 0.545, 0.055, 0.06, 0.06], [1.85, 0.58, 0.05, 0.055, 0.05], [1.68, 0.585, 0.02, 0.02, 0.02]], 0.25);
  const hump = body([[0.52, 0.56, 0.02, 0.02, 0.02], [0.3, 0.57, 0.09, 0.06, 0.05], [0, 0.575, 0.085, 0.055, 0.05], [-0.15, 0.575, 0.03, 0.02, 0.02]], 0.26);
  const root = body([[0.93, -0.41, 0.125, 0.05, 0.055, 4], [0.86, -0.41, 0.145, 0.065, 0.07, 4], [0.6, -0.4, 0.14, 0.05, 0.06, 3], [0.35, -0.39, 0.08, 0.02, 0.03, 3]], 0.84);
  b.both(() => {
    b.loft(blast, { color: 0x98221e, seg: 6 });
    b.loft(hump, { ...TOP, range: [0, 2], seg: 6 });
    b.loft(root, { seg: 7 });
    duct(b, root, 0.93, 0.25, { shrink: 0.86, lipR: 0.012 });
    b.loft(L.fuselage, { z0: 0.72, z1: 0.98, mat: 'decal', color: 0x23211f, a: 1, range: [-0.12, 0.32], offset: 0.004, step: 0.13, seg: 14 });
    for (let i = 0; i < 7; i++) { const a = -0.14 + i * 0.105, x = Math.cos(a) * 0.63, y = Math.sin(a) * 0.63; b.tube(c(0x30271f, HOT.soot), [[x - 0.04, y, 1], [x + 0.022, y, 0.93], [x + 0.036, y, 0.8 - (i % 2) * 0.05]], 0.03, 8); }
    b.box(TOP, [0.652, 0.13, 0.7], [0.02, 0.4, 0.16], [0, 0.12, 0.08], 0.006);
  });
}
function markings(b: AirBuilder) {
  b.both(() => b.mark(wingFace(WING, 3.3, -0.35, -1), 'star', 0.95));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -3.55, 0.14, s), 'star', 0.62);
    b.mark(bodySide(L.fuselage, -2.62, 0.16, s), 'n27', 0.5);
    b.mark(finFace(L.fin, 0.86, -5.02, s), 'star', 0.6);
    b.mark(bodySide(L.fuselage, -0.75, -0.24, s), 'dataRu', 0.1);
    b.mark(bodySide(L.fuselage, -1.6, -0.2, s), 'air150', 0.06);
  }
  b.both(() => b.mark(wingFace(WING, 1.15, -0.85, 1), 'neStan', 0.05));
}
export function buildLa7(def: AirDef): AirModel {
  const b = new AirBuilder(), top: V3 = [1.56, -0.36, 0.3], axle: V3 = [1.43, 0.33 - def.gearHeight, 0.6], f = fold(sub(axle, top), [-1, 0.1, 0.04]);
  airframe(b, top, f.axis, f.angle);
  markings(b);
  engine(b);
  duct(b, L.scoop, -1.24, 0.35, { shrink: 0.88, lipR: 0.014 });
  duct(b, L.scoop, -2.32, 0.2, { front: false, shrink: 0.88 });
  b.outer(() => {
    tub(b, L.fuselage, -0.42, -1.95, 0.5, GREY, { ribs: 4 });
    canopy(b, glass, FRAMES);
    sill(b, L.fuselage, glass, 0.5, -0.42, -1.95, TOP);
    seat(b, [0, -0.21, -1.03], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.19, -0.76], [0, 0.265, -0.75]], [[0.312, 0.272, -0.8], [0.311, 0.415, -0.795]]);
    b.box(c(0x4e5558), [0, 0.25, -1.45], [0.52, 0.62, 0.015], [-0.1, 0, 0]);
    b.box({ mat: 'glass' }, [0, 0.7, -1.5], [0.36, 0.3, 0.04]);
    b.box(c(0x141514), [0, 0.53, -0.58], [0.5, 0.16, 0.2]);
    reflector(b, [0, 0.76, -0.62]);
  });
  const shvak = def.weapons[0]!.muzzles[0]!;
  b.both((side) => {
    barrel(b, [shvak[0], shvak[1], shvak[2] + 0.13], 0.02, 0.3, { mat: 'dark' });
    b.own(leg(f.angle), top, f.axis, () => {
      gearLeg(b, top, axle, 0.33, 0.19, { inset: -0.16, dia: 0.06, color: 0x7f8f95 });
      const x = axle[0] + 0.15, disc: V3[] = Array.from({ length: 15 }, (_, i): V3 => { const a = -0.35 + (i / 14) * (Math.PI + 0.7); return [x, axle[1] + 0.02 + Math.sin(a) * 0.3, axle[2] + Math.cos(a) * 0.3]; });
      b.slab(disc, 0.014, { color: 0x86a9bd });
      b.rod(c(0x7f8f95), [1.52, -0.85, 0.44], [1.1, -0.5, 0.36], 0.022);
    }, 'gear');
    pylon(b, 2.05, 0.18, -0.34, -0.3, -0.5, 0.09);
    b.store(1, side > 0 ? 0 : 1, () => store(b, 'fab100', [2.05, -0.62, -0.1]));
    light(b, [4.88, -0.055, -0.15], side > 0 ? 0xff3020 : 0x30e060, 0.028);
  });
  const post: V3 = [0, 0, -4.42], hub: V3 = [0, -0.44, -4.68], t = fold(sub(hub, post), [0, 0.1, 1]);
  b.own(leg(t.angle, 0.2, 0.9), post, t.axis, () => { b.rod({ mat: 'steel' }, post, [0, -0.24, -4.56], 0.03); b.both(() => b.rod({ mat: 'steel' }, [0.07, -0.22, -4.55], [0.07, hub[1], hub[2]], 0.013)); b.box({ mat: 'steel' }, [0, -0.23, -4.55], [0.17, 0.05, 0.06]); wheel(b, hub, 0.15, 0.09); }, 'gear');
  pitot(b, [-4.05, -0.13, 0.3], 0.7);
  b.rod({ mat: 'steel' }, [0, 0.72, -2.46], [0, 1.31, -2.3], 0.02, 0.01);
  b.rod({ mat: 'dark' }, [0, 1.29, -2.3], [0, 1.52, -5.02], 0.004, 0.004, 4);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'brandt', outfit: 'soviet', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.21, -0.75], throttle: [0.311, 0.41, -0.795], pedal: [0.14, -0.13, -0.42] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.53, 0.36, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [RU.speed(def.vne), -0.104, 0.084, 0.041], [RU.horizon, 0, 0.084, 0.043], [RU.climb, 0.104, 0.084, 0.041],
    [RU.alt, -0.104, -0.018, 0.041], [RU.turn, 0, -0.018, 0.041], [RU.compass, 0.104, -0.018, 0.041],
    [RU.boost, -0.225, 0.054, 0.037], [RPM, 0.225, 0.054, 0.037], [RU.clock, -0.225, -0.041, 0.036], [HEAD, 0.225, -0.041, 0.036],
    [RU.fuel(464, 100), -0.155, -0.127, 0.0265], [RU.oilTemp, -0.052, -0.127, 0.0265], [RU.oil, 0.052, -0.127, 0.0265], [RU.air, 0.155, -0.127, 0.0265],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.745, -0.52], 0.092, 0.1);
  b.box({ mat: 'blur', color: 0xa8cbbb, a: 0.16 }, [0, 0.7, -1.476], [0.37, 0.3, 0.04]);
  b.cabin = {
    id: 'la7', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.2, 0.22, [-0.55, 0.95], -0.3), gear: (_, lever) => [-0.45 + lever * 0.9, 0, 0] },
  };
}
