import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { body } from '../../../../content/air/lines.ts';
import { SU27_LINES as L } from '../../../../content/modern/russia/su27.ts';
import { bodyBays, wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, burner, c, canopy, duct, gearLeg, light, nozzle, pitot, pod, pylon, controls, seat, store, type CanopySpec } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const TEAL = 0x5a8380, BAY = 0x9aa79f, GREEN = '#66e08a';
const glass = body([
  [7.95, 0.36, 0.2, 0.14, 0.1], [7.6, 0.37, 0.37, 0.36, 0.1], [7.1, 0.4, 0.46, 0.69, 0.1], [6.6, 0.43, 0.5, 0.94, 0.1], [6, 0.46, 0.52, 1.03, 0.1], [5.4, 0.5, 0.52, 0.94, 0.1], [4.7, 0.56, 0.48, 0.69, 0.1], [4, 0.62, 0.4, 0.44, 0.1],
]);
const FRAMES: CanopySpec = { bows: [[6.64, 0.07, -0.06], [4.95, 0.07, -0.05], [7.88, 0.05]], sill: 0.06 };

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [4.05, 6.15], over: [2.76, 3], open: -1.5, depth: 0.16 }, { at: [4.05, 6.15], over: [3, 3.24], open: 1.5, depth: 0.16 }], BAY);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 12, step: 0.5, ...nose.skin, cuts: [9.05, 7.25, 5.05, 6.95, ...nose.skin.cuts!],
    skip: (z, s) => z < 7.25 && z > 5.05 && s > 0.5 && s < 1.5,
  });
  nose.close();
  b.both(() => {
    const main = wingBays(b, L.wing, [{ at: [2.12, 2.85], over: [0.2, 0.67], open: 1.55, to: 0.35, depth: 0.15 }], BAY);
    b.wing(L.blend, { surf: 'blend', seg: 12, step: 0.22 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.6, ...main.skin, controls: [{ name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 2.6, to: 5.2, hinge: 0.8, gain: -0.32 }] });
    main.close();
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.5, cuts: [-5.6] });
    b.loft(L.boom, { surf: 'boom', seg: 7, step: 0.5 });
    b.node('elevator', [2.42, -0.1, -7.3], [1, 0, 0], 0.34, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 }));
    b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 0.62, to: 2.62, hinge: 0.72, gain: 0.4 }] });
    b.wing(L.ventral, { surf: 'ventral', axis: 1, seg: 7 });
  });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 5.3, -2.25, 1), 'star', 1.05);
    b.mark(wingFace(L.wing, 5.3, -2.25, -1), 'star', 1.05);
    b.mark(finFace(L.fin, 2.3, -7.02, 1), 'star', 0.8);
    b.mark(finFace(L.fin, 2.3, -7.02, -1), 'star', 0.8);
    b.mark(wingFace(L.wing, 3.4, -2.35, 1), 'neStan', 0.09);
    b.mark(bodySide(L.nacelle, 1.9, -0.75, 1), 'intake', 0.24);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 7.5, -0.12, s), 'n27', 0.52);
    b.mark(bodySide(L.fuselage, 5.85, 0.24, s), 'katapult', 0.2);
    b.mark(bodySide(L.fuselage, 8.35, -0.5, s), 'dataRu', 0.13);
  }
}
export function buildSu27(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  pitot(b, [0, -0.46, 11.2], 12, 0.018);
  b.outer(() => {
    tub(b, L.fuselage, 7.2, 5.05, 0.5, TEAL, { floor: -0.42 });
    canopy(b, glass, FRAMES);
    seat(b, [0, 0.27, 6.04], { modern: true, h: 0.9, lean: -0.22 });
    controls(b, [[0, 0.03, 6.505], [0, 0.69, 6.5]], [[0.41, 0.4, 6.3], [0.43, 0.55, 6.3]]);
    b.box(c(0x17191a), [0, 0.7, 6.9], [0.72, 0.4, 0.36], 0.05);
    hud(b, [0, 1.16, 6.86], 0.19, 0.2, { base: 0.12 });
  });
  b.sphere({ mat: 'glass' }, [-0.16, 0.6, 7.8], 0.13, [1, 1, 1], 18);
  b.cyl({}, [-0.16, 0.5, 7.72], 0.14, 0.13, 0.2, [-0.6, 0, 0], 18);
  b.loft(body([[5.42, 0.32, 0.03, 0.05, 0.05], [5.2, 0.32, 0.09, 0.1, 0.1], [4.4, 0.32, 0.11, 0.12, 0.12], [3.6, 0.3, 0.02, 0.02, 0.02]], -0.76), { seg: 6 });
  barrel(b, def.weapons[0].muzzles[0], 0.034, 0.35);
  b.slab([[-0.86, 0.24, 5.3], [-0.86, 0.42, 5.3], [-0.9, 0.44, 4.2], [-0.9, 0.22, 4.2]], 0.01, { mat: 'steel' });
  const m1 = def.weapons[1].muzzles[2];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    duct(b, L.nacelle, 2.6, 2.2, { shrink: 0.93, lipR: 0.02, wall: { mat: 'decal', color: 0x9aa09f } });
    b.slab([[0.9, -0.42, 2.58], [1.7, -0.42, 2.58], [1.68, -0.38, 0.6], [0.92, -0.38, 0.6]], 0.06);
    b.slab([[0.93, -0.5, 2.55], [1.67, -0.5, 2.55], [1.67, -0.72, 1.5], [0.93, -0.72, 1.5]], 0.02, c(0x8a9290));
    nozzle(b, [1.3, -0.42, -7.68], 0.6, 0.46, 1.25, 16);
    burner(b, [1.3, -0.42, -8.9], 0.43, 5.4, 1.75);
    b.box({}, [7.27, -0.01, -2.4], [0.1, 0.12, 3], 0.03);
    b.store(1, n, () => store(b, 'r73', [7.38, -0.01, -1.5]));
    pylon(b, m1[0], -0.9, -2.9, 0, -0.24, 0.1);
    b.box({}, [m1[0], -0.29, -1.6], [0.09, 0.09, 2.4], 0.02);
    b.store(1, 2 + n, () => store(b, 'r73', [m1[0], m1[1], -1.2]));
    pylon(b, 4.9, 0.6, -1.9, 0, -0.3, 0.12);
    pod(b, [4.9, -0.54, 0], 0.26, 1.75, 20, 0x8f9896);
    pylon(b, 3.6, 0.9, -2.2, -0.04, -0.38, 0.14);
    b.store(3, n, () => store(b, 'fab500', [3.6, -0.6, -0.4]));
    const top: V3 = [2.5, -0.08, -0.72], axle: V3 = [2.2, 0.5 - def.gearHeight, -0.9], f = fold(sub(axle, top), [-0.05, 0.04, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.5, 0.35, { inset: -0.3, dia: 0.09 }); b.rod(c(0xb9bdbb), [2.48, -0.1, 0.3], [2.5, -0.85, -0.76], 0.045); }, 'gear');
    light(b, [7.36, 0, -4], b.mirrored ? 0x30e060 : 0xff3020, 0.035);
    b.rod({ mat: 'steel' }, [0.5, -0.1, 8.9], [0.62, -0.08, 9.2], 0.011);
  });
  const top: V3 = [0, -0.46, 4.25], axle: V3 = [0, 0.34 - def.gearHeight, 4], f = fold(sub(axle, top), [0, 0.02, 1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.34, 0.2, { fork: true, dia: 0.07 });
    b.rod(c(0xb9bdbb), [0, -0.5, 5.2], [0, -1.05, 4.2], 0.04);
    b.slab([[0.22, 0.75 - def.gearHeight, 3.62], [-0.22, 0.75 - def.gearHeight, 3.62], [-0.2, 0.3 - def.gearHeight, 3.55], [0.2, 0.3 - def.gearHeight, 3.55]], 0.015, c(0x3a3d3e));
  }, 'gear');
  light(b, [0, 0.02, -10.68], 0xf4f0e0, 0.03);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'jetBlue', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.22, stick: [0, 0.64, 6.5], throttle: [0.43, 0.54, 6.3], pedal: [0.205, 0.385, 6.895] })] };
}

const PANEL = facing([0, 1.22, 6.08], 0.62, 0.43, 0.6);
function cockpit(b: AirBuilder, def: AirDef) {
  const dials: [Dial, x: number, y: number, r: number][] = [
    [SU.attack, -0.345, 0.1, 0.04], [SU.speed(1600, def.vne), -0.25, 0.1, 0.04], [SU.alt, -0.155, 0.1, 0.04], [SU.horizon, -0.045, 0.092, 0.051], [SU.climb, 0.066, 0.1, 0.04],
    [SU.g, -0.345, 0.004, 0.04], [SU.mach, -0.25, 0.004, 0.04], [SU.clock, -0.155, 0.004, 0.04], [SU.course, -0.045, -0.032, 0.051], [SU.rpm, 0.066, 0.004, 0.04],
    [SU.hydraulics, -0.345, -0.092, 0.04], [SU.fuel(9, 1), -0.25, -0.092, 0.04], [SU.heat, 0.066, -0.092, 0.04],
  ];
  for (const [d, x, y, r] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  screen(b, PANEL.s, 0.238, 0.075, 0.17, 0.17, { kind: 'situation', tone: GREEN, metric: true, range: 6000 }, null);
  screen(b, PANEL.s, 0.187, -0.108, 0.108, 0.108, { kind: 'stores', tone: GREEN, metric: true }, null);
  screen(b, PANEL.s, 0.33, -0.105, 0.085, 0.085, { kind: 'warner', tone: GREEN, metric: true }, null);
  combiner(b, [0, 1.17, 6.86], 0.19, 0.21);
  b.cabin = {
    id: 'su27', shape: { fuselage: L.fuselage, glass, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.18, 0.2, [-0.42, 0.75], 0.26),
  };
}
