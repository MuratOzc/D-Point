import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { BF109_LINES as L } from '../../../../content/ww2/germany/bf109k.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays, wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { DE } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const BLACK: Style = { color: 0x1f2322 }, GREY = 0x4f5658, BAY = 0x8a9186;
const glass = body([[0.5, 0.36, 0.23, 0.155, 0.1], [0.3, 0.36, 0.29, 0.38, 0.1, 2.6], [0.1, 0.36, 0.315, 0.53, 0.1, 3], [-0.35, 0.36, 0.33, 0.57, 0.1, 3], [-0.85, 0.36, 0.325, 0.55, 0.1, 2.8], [-1.15, 0.36, 0.3, 0.42, 0.1, 2.3], [-1.55, 0.36, 0.2, 0.2, 0.1]]);
const FRAMES: CanopySpec = { bows: [[0.08, 0.05, -0.02], [-0.84, 0.05], [0.46, 0.04]], rails: [[0.58, 0.032, 0.08, 0.46]], sill: 0.05 };
const spinner: [number, number][] = [[0, 0.64], [0.055, 0.625], [0.12, 0.56], [0.2, 0.43], [0.28, 0.26], [0.33, 0.1], [0.35, 0], [0.346, -0.05]];
const radiator = body([[-0.42, -0.4, 0.44, 0.06, 0.13, 5, 5], [-0.62, -0.4, 0.46, 0.05, 0.16, 5, 5], [-1, -0.38, 0.45, 0.03, 0.12, 5, 5], [-1.3, -0.35, 0.42, 0.01, 0.05, 5, 5]], 1.3);
const WING = [...wing([[0, -0.44, 0.52, 2.6, 0.2, 1.5], [0.46, -0.42, 0.515, 2.22, 0.16, 1.5]]), ...roundTip(L.wing, 2, 0.4, 0.8).slice(1)];

function airframe(b: AirBuilder, leg0: { top: V3; axis: V3; angle: number }) {
  const tail = bodyBays(b, L.fuselage, [{ at: [-4.42, -3.68], over: [2.8, 3], open: -1.5 }, { at: [-4.42, -3.68], over: [3, 3.2], open: 1.5 }], BAY);
  b.loft(L.fuselage, {
    surf: 'fuselage', capF: { mat: 'dark' }, seg: 13, ...tail.skin, cuts: [0.22, -0.9, 1.95, ...tail.skin.cuts!],
    skip: (z, s) => z < 0.22 && z > -0.9 && s > 0.5 && s < 1.5,
  });
  tail.close();
  b.both(() => {
    const main = wingBays(b, WING, [
      { at: [0.95, 1.72], over: [0.1, 0.27], open: -leg0.angle, from: 0.15, to: 0.9, carried: { pivot: leg0.top, axis: leg0.axis }, depth: 0.13 },
      { at: [1.72, 2.36], over: [0.1, 0.5], open: 1.6, depth: 0.13 },
    ], BAY);
    b.wing(WING, { surf: 'wing', ...main.skin, controls: [{ name: 'flap', from: 0.62, to: 2.92, hinge: 0.76, gain: -0.65 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3, to: 4.5, hinge: 0.76, gain: -0.34 }] });
    main.close();
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.6), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.12, to: 1.26, hinge: 0.66, gain: 0.4 }] });
    b.loft(radiator, { surf: 'radiator', seg: 8 });
  });
  b.wing(roundTip(L.fin, 1, 0.65, 0.6), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: 0.24, to: 1.3, hinge: 0.6, gain: 0.45 }] });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(WING, 3.75, -0.32, 1), 'crossWhite', 0.74);
    b.mark(wingFace(WING, 3.75, -0.32, -1), 'cross', 0.78);
    b.mark(wingFace(WING, 1.7, -0.86, 1), 'nichtBetreten', 0.05);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -2.12, 0.07, s), 'crossWhite', 0.54);
    b.mark(bodySide(L.fuselage, -1.4, 0.07, s), 'seven', 0.44);
    b.mark(bodySide(L.fuselage, -2.86, 0.1, s, 0.02), 'bar', 0.11);
    b.mark(bodySide(L.fuselage, -4.0, -0.02, s), 'handHoch', 0.05);
  }
  b.mark(bodySide(L.fuselage, -1.04, 0.36, 1), 'sprit', 0.13);
  b.mark(bodySide(L.fuselage, -0.7, -0.2, 1), 'dataDe', 0.16);
}
export function buildBf109(def: AirDef): AirModel {
  const b = new AirBuilder(), top: V3 = [0.98, -0.37, 0.2], axle: V3 = [1.42, 0.33 - def.gearHeight, 0.4], f = fold(sub(axle, top), [1, 0.1, -0.2]);
  airframe(b, { top, ...f });
  markings(b);
  propeller(b, [0, 0, 2.14], { r: 1.5, blades: 3, chord: 0.36, root: 0.28, twist: [56, 22], blade: 0x232a24, tip: 0x232a24, spinner, spinStyle: BLACK, spinBands: [BLACK, BLACK, BLACK, { color: 0xd9d8d0 }, BLACK, BLACK, BLACK] });
  barrel(b, [0, 0, 2.8], 0.028, 0.06);
  b.outer(() => {
    tub(b, L.fuselage, 0.22, -0.9, 0.5, GREY);
    canopy(b, glass, { ...FRAMES, frame: c(0x4d534f) });
    seat(b, [0, -0.17, -0.37], { h: 0.84 });
    controls(b, [[0, -0.12, -0.06], [0, 0.22, -0.045]], [[0.318, 0.085, -0.12], [0.289, 0.25, -0.12]]);
    b.box(c(0x3b4043), [0, 0.5, -0.83], [0.42, 0.72, 0.015], [-0.12, 0, 0]);
    b.box(c(0x141514), [0, 0.46, 0.14], [0.52, 0.14, 0.18]);
    reflector(b, [0, 0.72, 0.1]);
  });
  const intake = body([[1.52, 0.18, 0.12, 0.13, 0.13], [1.4, 0.18, 0.145, 0.15, 0.15], [1.05, 0.17, 0.15, 0.15, 0.15], [0.6, 0.15, 0.06, 0.08, 0.08]], 0.52);
  b.loft(intake, { seg: 7 });
  duct(b, intake, 1.52, 0.3, { shrink: 0.88 });
  const oil = body([[1.82, -0.48, 0.24, 0.06, 0.13, 3, 2.6], [1.5, -0.48, 0.27, 0.08, 0.17, 3, 2.6], [0.95, -0.47, 0.26, 0.05, 0.14, 3, 2.6], [0.75, -0.45, 0.22, 0.03, 0.09, 3, 2.6]]);
  b.loft(oil, { seg: 8 });
  duct(b, oil, 1.82, 0.3, { shrink: 0.9 });
  duct(b, oil, 0.75, 0.2, { front: false, shrink: 0.9 });
  b.both(() => {
    duct(b, radiator, -0.42, 0.25, { shrink: 0.92, lipR: 0.012 });
    for (let i = 0; i < 6; i++) b.tube(c(0x4a3a30, HOT.soot), [[0.4, -0.02, 1.86 - i * 0.165], [0.465, -0.02, 1.84 - i * 0.165], [0.495, -0.025, 1.76 - i * 0.165]], 0.032, 8);
    b.box(c(0x6a665e), [0.44, 0.045, 1.42], [0.06, 0.012, 1.1]);
    barrel(b, def.weapons[1]!.muzzles[0]!, 0.018, 0.2, { mat: 'dark' });
    b.box({ mat: 'dark' }, [0.17, 0.425, 1.62], [0.05, 0.03, 0.42], [0.05, 0, 0]);
    b.own(leg(f.angle), top, f.axis, () => gearLeg(b, top, axle, 0.33, 0.17, { inset: 0.14, dia: 0.05, color: 0x7f8783 }), 'gear');
  });
  const post: V3 = [0, 0, -3.74], hub: V3 = [0, 0.15 - 0.68, -4.04], t = fold(sub(hub, post), [0, 0.12, -1]);
  b.own(leg(t.angle), post, t.axis, () => { b.rod({ mat: 'steel' }, post, [0, -0.36, -3.95], 0.026); b.both(() => b.rod({ mat: 'steel' }, [0.06, -0.34, -3.94], [0.06, hub[1], hub[2]], 0.012)); wheel(b, hub, 0.15, 0.09); }, 'gear');
  pylon(b, 0, 0.42, -0.55, -0.45, -0.72, 0.14);
  b.store(2, 0, () => store(b, 'sc250', [0, -0.92, -0.05]));
  light(b, [4.95, 0.09, -0.02], 0xff3020, 0.028);
  light(b, [-4.95, 0.09, -0.02], 0x30e060, 0.028);
  pitot(b, [-4.35, 0.02, 0.2], 0.62);
  b.rod({ mat: 'steel' }, [0, 0.55, -1.75], [0, 0.95, -1.82], 0.012, 0.007);
  b.tube({ mat: 'steel' }, Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * 0.11, 0.66 + Math.sin(a) * 0.11, -1.95]; }), 0.01, 6);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'brandt', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.2, stick: [0, 0.16, -0.045], throttle: [0.289, 0.245, -0.12], pedal: [0.165, 0.118, 0.3] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const { s, o } = facing(def.cockpit, 0.5, 0.35, 0.6), rows = [[DE.alt, DE.speed(def.vne), DE.horizon, DE.compass, DE.climb], [DE.turn, DE.boost, DE.clock, DE.rpm, DE.coolant], [DE.fuel, DE.rounds('MK 108', 0, 65, 13), DE.rounds('MG 131', 1, 600, 100), DE.oil]];
  const dials = rows.flatMap((row, j) => row.map((d, i): [typeof d, x: number, y: number, r: number] => [d, (i - (row.length - 1) / 2) * 0.09, 0.086 - j * 0.088, 0.037]));
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  pane(b, [0, 0.745, 0.12], 0.079, 0.115);
  b.cabin = {
    id: 'bf109k', shape: { fuselage: L.fuselage, glass, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.5, 0.85], 0.28),
  };
}
