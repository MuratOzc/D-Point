import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { LA7_LINES as L } from '../../../../content/ww2/ussr/la7.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, sub, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, sill, tub } from '../../air/cockpit.ts';
import { gearLever, hands } from '../../air/moves.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, light, pitot, pylon, seat, store, wheel } from '../../air/details.ts';
import { type Dial, RADIAL, RU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { openWells } from '../fittings.ts';
import { engine, mainLeg } from './la7shape.ts';
import { facing, gauge } from '../../air/panel.ts';

const GREY = 0x5f6d74, BAY = 0x7f8f95, TOP: Style = { color: 0x59676e }, LEG: Style = { color: BAY };
const glass = body([[-0.25, 0.49, 0.19, 0.17, 0.1, 2], [-0.4, 0.49, 0.27, 0.29, 0.1, 2], [-0.54, 0.49, 0.33, 0.405, 0.1, 1.8], [-0.717, 0.49, 0.362, 0.424, 0.1, 1.75], [-1.378, 0.49, 0.362, 0.424, 0.1, 1.75], [-1.835, 0.49, 0.335, 0.362, 0.1, 1.8], [-2.1, 0.49, 0.25, 0.325, 0.1, 1.85], [-2.28, 0.49, 0.13, 0.305, 0.1, 2]]);
const FRAMES: CanopySpec = { bows: [[-0.717, 0.045], [-1.378, 0.045], [-1.835, 0.03], [-0.29, 0.04]], rails: [[0.62, 0.032, -0.7, -0.29], [0.56, 0.028, -1.37, -0.73]], sill: 0.055 };
const WING = [...wing([[0, -0.45, 1.12, 2.84, 0.11, 1.5]]), ...L.wing];

function airframe(b: AirBuilder) {
  const tail = bodyBays(b, L.fuselage, [{ at: [-4.86, -4.28], over: [2.72, 3], open: -1.4 }, { at: [-4.86, -4.28], over: [3, 3.28], open: 1.4 }, { at: [0.2, 0.92], over: [3.05, 3.34], open: -1.5 }, { at: [0.2, 0.92], over: [2.66, 2.95], open: 1.5 }], BAY);
  b.loft(L.fuselage, { surf: 'fuselage', seg: 14, ...tail.skin, cuts: [-0.42, -2.25, ...tail.skin.cuts!], skip: (z, s) => z < -0.42 && z > -2.25 && s > 0.5 && s < 1.5 });
  tail.close();
  b.loft(L.scoop, { surf: 'scoop', seg: 9 });
  b.both(() => {
    const main = openWells(b, WING, [{ at: [0.02, 1.68], over: [0.08, 0.32], depth: 0.1 }], BAY);
    b.wing(WING, { surf: 'wing', ...main.skin, controls: [{ name: 'flap', from: 0.74, to: 3.02, hinge: 0.78, gain: -0.9 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.08, to: 4.5, hinge: 0.76, gain: -0.32 }] });
    main.close();
    b.wing(L.tailplane, { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 1.48, hinge: 0.55, gain: 0.4 }] });
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: 0.16, to: 1.5, hinge: 0.58, gain: 0.45 }] });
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
  const b = new AirBuilder(), top: V3 = [1.6, -0.385, 0.4], axle: V3 = [1.47, 0.33 - def.gearHeight, 0.69], f = fold(sub(axle, top), [-1, -0.045, 0.02]);
  const root: V3 = [1.12, -0.4, 0.42], knee: V3 = [1.52, -0.88, 0.53], stay = fold(sub(knee, root), [-1, 0.05, 0]);
  airframe(b);
  markings(b);
  engine(b);
  duct(b, L.scoop, -1.13, 0.35, { shrink: 0.88, lipR: 0.014 });
  duct(b, L.scoop, -2.32, 0.2, { front: false, shrink: 0.88 });
  b.outer(() => {
    tub(b, L.fuselage, -0.42, -2.25, 0.5, GREY, { ribs: 4 });
    canopy(b, glass, FRAMES);
    sill(b, L.fuselage, glass, 0.5, -0.42, -2.25, TOP);
    seat(b, [0, -0.21, -1.03], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.19, -0.76], [0, 0.265, -0.75]], [[0.312, 0.272, -0.8], [0.311, 0.415, -0.795]]);
    b.box(c(0x4e5558), [0, 0.25, -1.45], [0.52, 0.62, 0.015], [-0.1, 0, 0]);
    b.box({ mat: 'glass' }, [0, 0.68, -1.5], [0.27, 0.28, 0.04]);
    b.box(c(0x141514), [0, 0.53, -0.58], [0.5, 0.16, 0.2]);
    reflector(b, [0, 0.76, -0.62]);
  });
  const shvak = def.weapons[0]!.muzzles[0]!;
  b.both((side) => {
    barrel(b, [shvak[0], shvak[1], shvak[2] + 0.13], 0.02, 0.3, { mat: 'dark' });
    b.own(leg(f.angle, 0.001), top, f.axis, () => mainLeg(b, top, axle, { color: 0x86a9bd }, LEG), 'gear');
    b.own(leg(stay.angle, 0.6, 0.95, true), root, stay.axis, () => b.rod(LEG, knee, root, 0.024));
    pylon(b, 2.05, 0.18, -0.34, -0.36, -0.55, 0.09);
    b.store(1, side > 0 ? 0 : 1, () => store(b, 'fab100', [2.05, -0.67, -0.1]));
    light(b, [4.88, -0.133, -0.09], side > 0 ? 0xff3020 : 0x30e060, 0.02);
  });
  const post: V3 = [0, 0, -4.42], hub: V3 = [0, -0.33, -4.68], t = fold(sub(hub, post), [0, 0.1, 1]);
  b.own(leg(t.angle, 0.2, 0.9), post, t.axis, () => { b.rod({ mat: 'steel' }, post, [0, -0.15, -4.53], 0.03); b.both(() => b.rod({ mat: 'steel' }, [0.07, -0.14, -4.53], [0.07, hub[1], hub[2]], 0.013)); b.box({ mat: 'steel' }, [0, -0.145, -4.53], [0.17, 0.05, 0.06]); wheel(b, hub, 0.165, 0.09); }, 'gear');
  pitot(b, [-3.675, -0.215, 0.38], 1.22, 0.018);
  b.rod(TOP, [0, 0.76, -2.385], [0, 1.378, -2.255], 0.028, 0.014);
  b.rod(TOP, [0, 1.48, -4.91], [0, 1.615, -4.91], 0.012, 0.006, 6);
  b.rod({ mat: 'dark' }, [0, 1.37, -2.26], [0, 1.61, -4.91], 0.004, 0.004, 4);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'brandt', outfit: 'soviet', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.21, -0.75], throttle: [0.311, 0.41, -0.795], pedal: [0.14, -0.13, -0.42] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.53, 0.36, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [RU.speed(def.vne), -0.104, 0.084, 0.041], [RU.horizon, 0, 0.084, 0.043], [RU.climb, 0.104, 0.084, 0.041],
    [RU.alt, -0.104, -0.018, 0.041], [RU.turn, 0, -0.018, 0.041], [RU.compass, 0.104, -0.018, 0.041],
    [RU.boost, -0.225, 0.054, 0.037], [RADIAL.rpm, 0.225, 0.054, 0.037], [RU.clock, -0.225, -0.041, 0.036], [RADIAL.heads, 0.225, -0.041, 0.036],
    [RU.fuel(464, 100), -0.155, -0.127, 0.0265], [RU.oilTemp, -0.052, -0.127, 0.0265], [RU.oil, 0.052, -0.127, 0.0265], [RU.air, 0.155, -0.127, 0.0265],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.745, -0.52], 0.092, 0.1);
  b.box({ mat: 'blur', color: 0xa8cbbb, a: 0.16 }, [0, 0.68, -1.476], [0.28, 0.28, 0.04]);
  b.cabin = {
    id: 'la7', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.2, 0.22, [-0.55, 0.95], -0.3), gear: gearLever(-0.45, 0.9) },
  };
}
