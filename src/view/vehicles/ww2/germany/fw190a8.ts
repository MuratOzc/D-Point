import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { FW190_LINES as L } from '../../../../content/ww2/germany/fw190a8.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { hands, pane, reflector, sill, tub } from '../../air/cockpit.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { DE, type Dial, type Readings } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const BLACK: Style = { color: 0x1c1f1f }, GREY = 0x4a5153, BAY = 0x8a9186, TOP: Style = { color: 0x5b5f63 }, HUB: V3 = [0, 0, 1.91], TAU = Math.PI * 2;
const glass = body([[-0.66, 0.47, 0.27, 0.27, 0.1, 2.2], [-0.82, 0.47, 0.3, 0.36, 0.1, 2.3], [-1.16, 0.47, 0.325, 0.51, 0.1, 2.5], [-1.34, 0.47, 0.333, 0.53, 0.1, 2.4], [-1.65, 0.47, 0.335, 0.5, 0.1, 2.3], [-2, 0.47, 0.32, 0.425, 0.1, 2.2], [-2.36, 0.47, 0.285, 0.34, 0.1, 2.1]]);
const hood = body([[-2.33, 0.47, 0.293, 0.352, 0.1, 2.1], [-2.6, 0.47, 0.262, 0.298, 0.1, 2], [-2.95, 0.47, 0.21, 0.215, 0.1, 2], [-3.3, 0.47, 0.12, 0.09, 0.05, 2]]);
const FRAMES: CanopySpec = { bows: [[-1.17, 0.055, -0.06], [-0.69, 0.04], [-2.33, 0.045]], rails: [[0.62, 0.04, -1.14, -0.7]], sill: 0.055 };
const spinner: [number, number][] = [[0, 0.44], [0.055, 0.43], [0.12, 0.385], [0.185, 0.3], [0.232, 0.18], [0.258, 0.05], [0.27, -0.07], [0.268, -0.12]];
const WING = [...wing([[0, -0.36, 0.77, 2.5, 0.17, 2]]), ...roundTip(L.wing, 2, 0.42, 0.62)];
const FUEL: Dial = { face: { ...DE.fuel.face, scale: [[0, -140], [600, 140]], major: 200, minor: 50, arcs: [[0, 90, '#d0402f']] }, hands: [{ of: (r: Readings) => r.fuel * 524, scale: [[0, -140], [600, 140]], shape: 'long' }] };
const OIL_TEMP: Dial = { ...DE.coolant, face: { ...DE.coolant.face, title: 'Öltemperatur' } };

function airframe(b: AirBuilder, top: V3, axis: V3, angle: number) {
  b.loft(L.fuselage, { surf: 'fuselage', capR: {}, seg: 14, cuts: [-0.78, -2.25], skip: (z, s) => z < -0.78 && z > -2.25 && s > 0.5 && s < 1.5 });
  b.both(() => {
    const carried = { pivot: top, axis }, main = wingBays(b, WING, [
      { at: [1.2, 2.14], over: [0.07, 0.25], open: -angle, from: 0.15, to: 0.9, carried, depth: 0.12 },
      { at: [0.82, 1.2], over: [0.04, 0.36], open: -angle, from: 0.15, to: 0.9, carried, depth: 0.14 },
      { at: [0.42, 0.82], over: [0.04, 0.36], open: -1.45, depth: 0.14 },
    ], BAY);
    b.wing(WING, { surf: 'wing', ...main.skin, controls: [{ name: 'flap', from: 0.68, to: 2.94, hinge: 0.75, gain: -0.95 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3, to: 4.76, hinge: 0.74, gain: -0.32 }] });
    main.close();
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.5), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 1.6, hinge: 0.52, gain: 0.4 }] });
  });
  b.wing(roundTip(L.fin, 1, 0.6, 0.6), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: -0.12, to: 1.28, hinge: 0.62, gain: 0.45 }] });
}
function engine(b: AirBuilder): void {
  duct(b, L.fuselage, 1.78, 0.42, { shrink: 0.95, lipR: 0.022 });
  const blades = (): void => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, at = (r: number, d: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
      b.slab([at(0.24, -0.14, 1.69), at(0.425, -0.07, 1.7), at(0.425, 0.09, 1.6), at(0.24, 0.16, 1.6)], 0.008, c(0x8e9292, 0.5));
    }
  };
  b.node('prop', [0, 0, 1.65], [0, 0, 1], 26, blades);
  b.own((o, m) => { o.visible = !m.first && m.spin > 0.36; }, [0, 0, 1.68], [0, 0, 1], () => b.ringFlat({ mat: 'blur', color: 0x5a5d5d, a: 0.55 }, [0, 0, 1.68], 0.24, 0.43, [0, 0, 0], 32));
  b.cyl(c(0x3b3e3e), [0, 0, 1.6], 0.24, 0.24, 0.4, 24);
  propeller(b, HUB, { r: 1.65, blades: 3, chord: 0.34, root: 0.24, twist: [56, 23], blade: 0x262c27, tip: 0x262c27, spinner, spinStyle: BLACK, spinBands: [BLACK, BLACK, { color: 0xd9d8d0 }, BLACK, BLACK, BLACK, BLACK] });
  const bulge = body([[1.4, -0.2, 0.02, 0.02, 0.02], [1.25, -0.2, 0.1, 0.09, 0.1], [0.95, -0.2, 0.125, 0.11, 0.12], [0.7, -0.17, 0.09, 0.08, 0.07], [0.56, -0.15, 0.03, 0.02, 0.02]], 0.585);
  b.both(() => {
    b.loft(bulge, { seg: 7 });
    b.loft(L.fuselage, { z0: -0.12, z1: 0.52, mat: 'decal', color: 0x23211f, a: 1, range: [-0.13, 0.36], offset: 0.004, step: 0.16, seg: 14 });
    for (let i = 0; i < 6; i++) { const y = 0.29 - i * 0.075, x = 0.6 - Math.abs(y - 0.05) * 0.12; b.tube(c(0x30271f, HOT.soot), [[x - 0.05, y, 0.55], [x + 0.025, y, 0.47], [x + 0.045, y, 0.32 - (i % 2) * 0.07]], 0.032, 8); }
    for (const z of [0.12, 0.05, -0.05]) b.box(c(0x3b3f40), [0.608, 0.13, z], [0.022, 0.3, 0.035], [0, 0.35, 0.05], 0.006);
  });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(WING, 3.95, -0.42, 1), 'crossWhite', 0.8);
    b.mark(wingFace(WING, 3.95, -0.42, -1), 'cross', 0.84);
    b.mark(wingFace(WING, 1.85, -0.9, 1), 'nichtBetreten', 0.05);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -3.35, 0.08, s, 0.02), 'crossWhite', 0.56);
    b.mark(bodySide(L.fuselage, -2.66, 0.08, s, 0.02), 'n09', 0.42);
    b.mark(bodySide(L.fuselage, -4.72, -0.12, s), 'handHoch', 0.05);
  }
  b.mark(bodySide(L.fuselage, -2.05, 0.4, -1), 'sprit', 0.12);
}
export function buildFw190(def: AirDef): AirModel {
  const b = new AirBuilder(), top: V3 = [2.1, -0.32, 0.2], axle: V3 = [1.8, 0.35 - def.gearHeight, 0.6], f = fold(sub(axle, top), [-1, 0.12, 0.05]);
  airframe(b, top, f.axis, f.angle);
  markings(b);
  b.outer(() => engine(b));
  b.outer(() => {
    tub(b, L.fuselage, -0.78, -2.25, 0.5, GREY);
    canopy(b, glass, { ...FRAMES, frame: c(0x4d534f) });
    sill(b, L.fuselage, glass, 0.5, -0.78, -2.25, TOP);
    b.loft(hood, { ...TOP, range: [0, 2], seg: 12 });
    seat(b, [0, -0.19, -1.52], { h: 0.84 });
    controls(b, [[0, -0.335, -1.17], [0, 0.235, -1.155]], [[0.352, 0.15, -1.216], [0.304, 0.345, -1.216]]);
    b.box(c(0x3b4043), [0, 0.74, -1.98], [0.32, 0.32, 0.015], [-0.1, 0, 0]);
    b.box(c(0x141514), [0, 0.56, -0.92], [0.5, 0.14, 0.2]);
    reflector(b, [0, 0.77, -1.03]);
  });
  const blister = body([[0.66, 0.66, 0.02, 0.02, 0.02], [0.52, 0.665, 0.045, 0.05, 0.05], [0.1, 0.68, 0.05, 0.06, 0.05], [-0.35, 0.7, 0.02, 0.02, 0.02]], 0.115);
  const gunCover = body([[-0.24, -0.15, 0.14, 0.02, 0.05], [-0.45, -0.145, 0.19, 0.075, 0.05], [-0.85, -0.17, 0.19, 0.075, 0.05], [-1.2, -0.21, 0.13, 0.02, 0.05]], 0.91);
  const mg = def.weapons[0].muzzles, nose = def.weapons[1].muzzles[0];
  b.both((side) => {
    b.loft(blister, { ...TOP, seg: 6 });
    barrel(b, nose, 0.018, 0.25, { mat: 'dark' });
    b.loft(gunCover, { ...TOP, range: [0, 2], seg: 6 });
    for (const m of mg.filter((q) => q[0] > 0)) { barrel(b, m, 0.017, 0.5); b.cyl({ mat: 'steel' }, [m[0], m[1], m[2] - 0.3], 0.027, 0.027, 0.16, 12); }
    b.own(leg(f.angle), top, f.axis, () => {
      gearLeg(b, top, axle, 0.35, 0.18, { inset: -0.16, dia: 0.062, color: 0x7f8783 });
      b.rod(c(0x7f8783), [1.97, -0.95, 0.42], [1.55, -0.45, 0.25], 0.026);
    }, 'gear');
    b.rod({ mat: 'steel' }, [1.95, -0.09, -0.15], [1.95, 0.02, -0.15], 0.006);
    light(b, [side * 5.23, 0.1, -0.1].map((q, i) => (i ? q : Math.abs(q))) as unknown as V3, side > 0 ? 0xff3020 : 0x30e060, 0.03);
  });
  const post: V3 = [0, -0.12, -5.62], hub: V3 = [0, -0.5, -5.82];
  b.own(leg(-0.7, 0.15, 0.9, true), post, [1, 0, 0], () => { b.rod({ mat: 'steel' }, post, [0, -0.28, -5.72], 0.032); b.both(() => b.rod({ mat: 'steel' }, [0.075, -0.26, -5.71], [0.075, hub[1], hub[2]], 0.014)); b.box({ mat: 'steel' }, [0, -0.27, -5.71], [0.18, 0.05, 0.07]); wheel(b, hub, 0.175, 0.1); }, 'gear');
  pylon(b, 0, 0.36, -0.75, -0.56, -0.84, 0.17);
  b.store(2, 0, () => store(b, 'sc250', [0, -1.02, -0.2]));
  pitot(b, [-4.85, 0.05, 0.12], 0.62);
  b.rod({ mat: 'dark' }, [0, 1, -1.75], [0, 1.52, -5.76], 0.004, 0.004, 4);
  b.rod({}, [0, 1.42, -5.74], [0, 1.56, -5.78], 0.022, 0.006);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'veit', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.16, stick: [0, 0.175, -1.155], throttle: [0.304, 0.34, -1.216], pedal: [0.132, 0.06, -0.865] })] };
}

const PANEL = facing([0, 0.78, -1.5], 0.57, 0.335, 0.55);
function cockpit(b: AirBuilder, def: AirDef) {
  const dials: [Dial, x: number, y: number, r: number][] = [
    [DE.speed(def.vne), -0.205, 0.045, 0.039], [DE.horizon, -0.1025, 0.047, 0.045], [DE.climb, 0, 0.045, 0.039], [DE.compass, 0.1025, 0.045, 0.039], [DE.boost, 0.205, 0.045, 0.039],
    [DE.alt, -0.235, -0.052, 0.039], [DE.turn, -0.142, -0.052, 0.036], [DE.rounds('MG 151', 0, 780, 130), -0.047, -0.052, 0.036], [DE.rounds('MG 131', 1, 950, 190), 0.047, -0.052, 0.036], [DE.clock, 0.142, -0.052, 0.036], [DE.rpm, 0.235, -0.052, 0.039],
    [FUEL, -0.085, -0.145, 0.029], [DE.oil, 0, -0.145, 0.029], [OIL_TEMP, 0.085, -0.145, 0.029],
  ];
  for (const [d, x, y, r] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  pane(b, [0, 0.757, -1.007], 0.079, 0.115);
  b.cabin = {
    id: 'fw190a8', shape: { fuselage: L.fuselage, glass, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.5, 0.85], 0.28),
  };
}
