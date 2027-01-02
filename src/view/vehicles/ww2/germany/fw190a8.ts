import * as THREE from 'three';
import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { FW190_LINES as L } from '../../../../content/ww2/germany/fw190a8.ts';
import { body, secAt, wing } from '../../../../content/air/lines.ts';
import { AirBuilder, type AirModel, bodySide, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, sill, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, c, controls, duct, light, pitot, pylon, seat, store, wheel } from '../../air/details.ts';
import { DE, RADIAL, type Dial } from '../../air/dials.ts';
import { fold, leg, spinning } from '../../air/live.ts';
import { airscrew } from '../airscrew.ts';
import { openWells } from '../fittings.ts';
import { hood, mainLeg } from './fw190shape.ts';
import { facing, gauge } from '../../air/panel.ts';

const BLACK: Style = { color: 0x1c1f1f }, GREY = 0x4a5153, BAY = 0x3d423e, TOP: Style = { color: 0x5b5f63 }, SLAT: Style = { color: 0x737b7f }, UNDER: Style = { color: 0x93a3a7 }, INNER: Style = { color: 0x59605b }, HUB: V3 = [0, 0, 1.91], TAU = Math.PI * 2;
const glass = body([[-0.66, 0.47, 0.27, 0.27, 0.1, 2.2], [-0.82, 0.47, 0.3, 0.36, 0.1, 2.3], [-1.16, 0.47, 0.325, 0.51, 0.1, 2.5], [-1.34, 0.47, 0.333, 0.53, 0.1, 2.4], [-1.65, 0.47, 0.335, 0.5, 0.1, 2.3], [-2, 0.47, 0.32, 0.425, 0.1, 2.2], [-2.36, 0.47, 0.285, 0.34, 0.1, 2.1]]);
const deck = body([[-0.7, 0.72, 0.15, 0.1, 0.1], [-0.95, 0.605, 0.235, 0.1, 0.1], [-1.18, 0.495, 0.315, 0.1, 0.1], [-1.6, 0.5, 0.276, 0.1, 0.1], [-1.9, 0.515, 0.255, 0.1, 0.1], [-2.3, 0.53, 0.23, 0.1, 0.1]]);
const spinner: [number, number][] = [[0, 0.44], [0.03, 0.437], [0.06, 0.428], [0.118, 0.385], [0.152, 0.338], [0.176, 0.289], [0.194, 0.242], [0.208, 0.194], [0.22, 0.13], [0.23, 0.05], [0.237, -0.04], [0.243, -0.13]];
const WING = [...wing([[0, -0.36, 0.77, 2.5, 0.17, 2]]), ...roundTip(L.wing, 2, 0.42, 0.62)];
const OIL_TEMP: Dial = { ...DE.coolant, face: { ...DE.coolant.face, title: 'Öltemperatur' } };

function airframe(b: AirBuilder) {
  b.loft(L.fuselage, { surf: 'fuselage', capR: {}, seg: 14, cuts: [-0.78, -2.25], skip: (z, s) => z < -0.78 && z > -2.25 && s > 0.5 && s < 1.5 });
  b.both(() => {
    const main = openWells(b, WING, [{ at: [1.2, 2.12], over: [0.075, 0.25], depth: 0.12 }, { at: [0.45, 1.2], over: [0.07, 0.4], depth: 0.16 }], BAY);
    b.wing(WING, { surf: 'wing', ...main.skin, controls: [{ name: 'flap', from: 0.68, to: 2.94, hinge: 0.75, gain: -0.95 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3, to: 4.76, hinge: 0.74, gain: -0.32 }] });
    main.close();
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.5), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 1.6, hinge: 0.52, gain: 0.4 }] });
  });
  b.wing(roundTip(L.fin, 1, 0.6, 0.6), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: -0.12, to: 1.28, hinge: 0.62, gain: 0.45 }] });
}
function engine(b: AirBuilder): void {
  duct(b, L.fuselage, 1.78, 0.42, { shrink: 0.95, lipR: 0.022 });
  const fan = (): void => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, at = (r: number, d: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
      b.slab([at(0.24, -0.14, 1.69), at(0.425, -0.07, 1.7), at(0.425, 0.09, 1.6), at(0.24, 0.16, 1.6)], 0.008, c(0x8e9292, 0.5));
    }
  };
  b.node('prop', [0, 0, 1.65], [0, 0, 1], 26, fan);
  b.own(spinning, [0, 0, 1.68], [0, 0, 1], () => b.ringFlat({ mat: 'blur', color: 0x5a5d5d, a: 0.55 }, [0, 0, 1.68], 0.24, 0.43, [0, 0, 0], 32));
  b.cyl(c(0x3b3e3e), [0, 0, 1.6], 0.24, 0.24, 0.4, 24);
  const cone = [...spinner].reverse();
  b.lathe(BLACK, cone.slice(0, -5), HUB, [0, 0, 0], 32);
  b.lathe({ color: 0xd9d8d0 }, cone.slice(-6, -3), HUB, [0, 0, 0], 32);
  b.lathe(BLACK, cone.slice(-4), HUB, [0, 0, 0], 32);
  airscrew(b, HUB, { r: 1.65, blades: 3, chord: [[0.27, 0.13], [0.4, 0.17], [0.55, 0.27], [0.72, 0.335], [0.9, 0.345], [1.1, 0.315], [1.3, 0.25], [1.48, 0.165], [1.58, 0.1], [1.65, 0.02]], twist: [62, 24], blade: 0x262c27, cuff: 0.075 });
  const bulge = body([[1.37, -0.19, 0.015, 0.05, 0.05, 2.6], [1.31, -0.19, 0.06, 0.1, 0.1, 2.8], [1.2, -0.19, 0.09, 0.122, 0.122, 2.8], [1.0, -0.188, 0.1, 0.124, 0.122, 2.8], [0.82, -0.172, 0.09, 0.108, 0.1, 2.7], [0.66, -0.13, 0.055, 0.066, 0.05, 2.5], [0.57, -0.1, 0.012, 0.03, 0.02, 2.4]], 0.6);
  b.both(() => {
    b.loft(bulge, { seg: 7 });
    b.loft(L.fuselage, { z0: 0.485, z1: 0.555, mat: 'decal', color: 0x161514, a: 1, range: [-0.3, 0.4], offset: 0.003, step: 0.04, seg: 16 });
    const skinX = (y: number, z: number) => { const s = secAt(L.fuselage, z), n = y > 0 ? s.n : s.m; return s.w * (1 - (Math.abs(y) / (y > 0 ? s.t : s.b)) ** n) ** (1 / n); };
    for (let i = 0; i < 5; i++) b.cyl(c(0x3a2d23, 0.95), [skinX(0.3 - i * 0.1, 0.52) - 0.035, 0.3 - i * 0.1, 0.51], 0.036, 0.036, 0.085, [0, 0.35, 0], 10);
    for (const z of [0.135, 0.06, -0.11]) {
      const row = (y: number, q: [dz: number, out: number][]) => q.map(([dz, out]): V3 => [skinX(y, z + dz) + out, y, z + dz]), ys = [0.33, 0.2, 0.08, -0.04, -0.13];
      b.rings(ys.map((y) => row(y, [[0.037, -0.01], [0.037, 0.004], [-0.03, 0.034], [-0.037, 0.03], [-0.037, -0.01]])), SLAT);
      b.rings(ys.map((y) => row(y, [[-0.037, 0.001], [-0.037, 0.026], [-0.041, 0.026], [-0.041, 0.001]])), { mat: 'dark' });
    }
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
  const b = new AirBuilder(), top: V3 = [2.1, -0.235, 0.2], axle: V3 = [1.74, 0.35 - def.gearHeight, 0.58], f = fold(sub(axle, top), [-1, -0.11, -0.08]);
  const root: V3 = [1.62, -0.36, 0.2], stay = fold(sub([1.98, -0.9, 0.36], root), [-1, -0.06, 0]);
  airframe(b);
  markings(b);
  b.outer(() => engine(b));
  b.outer(() => {
    tub(b, L.fuselage, -0.78, -2.25, 0.5, GREY);
    hood(b, c(0x4d534f), TOP);
    sill(b, L.fuselage, deck, 0.5, -0.78, -2.25, { color: 0x4f5558 });
    seat(b, [0, -0.19, -1.52], { h: 0.84 });
    controls(b, [[0, -0.335, -1.17], [0, 0.235, -1.155]], [[0.352, 0.15, -1.216], [0.304, 0.345, -1.216]]);
    b.box(c(0x3b4043), [0, 0.72, -1.98], [0.24, 0.28, 0.015], [-0.1, 0, 0]);
    b.box(c(0x141514), [0, 0.56, -0.92], [0.5, 0.14, 0.2]);
    reflector(b, [0, 0.77, -1.03]);
  });
  const blister = body([[0.56, 0.665, 0.03, 0.02, 0.03], [0.42, 0.67, 0.065, 0.052, 0.05], [0.1, 0.685, 0.085, 0.07, 0.05], [-0.25, 0.69, 0.075, 0.07, 0.05], [-0.5, 0.69, 0.045, 0.06, 0.04], [-0.66, 0.69, 0.02, 0.045, 0.02]], 0.115);
  const panel = body([[-0.38, -0.085, 0.13, 0.015, 0.03, 4], [-0.46, -0.083, 0.155, 0.032, 0.03, 4], [-0.95, -0.108, 0.155, 0.032, 0.03, 4], [-1.07, -0.118, 0.14, 0.012, 0.03, 4]], 2.37);
  const gunCover = body([[-0.24, -0.15, 0.14, 0.02, 0.05], [-0.45, -0.145, 0.19, 0.075, 0.05], [-0.85, -0.17, 0.19, 0.075, 0.05], [-1.2, -0.21, 0.13, 0.02, 0.05]], 0.91);
  const fillet = body([[-1.1, -0.4, 0.1, 0.1, 0.06, 1.1, 2], [-1.35, -0.4, 0.17, 0.18, 0.085, 1.1, 2], [-1.55, -0.405, 0.18, 0.18, 0.08, 1.1, 2], [-1.75, -0.41, 0.14, 0.15, 0.07, 1.15, 2], [-1.95, -0.415, 0.09, 0.11, 0.055, 1.3, 2], [-2.2, -0.42, 0.045, 0.06, 0.035, 1.6, 2], [-2.45, -0.425, 0.01, 0.015, 0.01, 2, 2]], 0.43);
  const mg = def.weapons[0].muzzles, nose = def.weapons[1].muzzles[0];
  b.both((side) => {
    b.loft(blister, { ...TOP, seg: 6 });
    barrel(b, nose, 0.018, 0.25, { mat: 'dark' });
    b.loft(gunCover, { ...TOP, range: [0, 2], seg: 6 });
    b.loft(panel, { ...TOP, range: [0, 2], seg: 6 });
    b.loft(fillet, { ...SLAT, seg: 8 });
    for (const m of mg.filter((q) => q[0] > 0)) { barrel(b, m, 0.017, 0.5); b.cyl({ mat: 'steel' }, [m[0], m[1], m[2] - 0.3], 0.027, 0.027, 0.16, 12); }
    b.own(leg(f.angle, 0.001), top, f.axis, () => {
      mainLeg(b, top, axle, UNDER, INNER);
    }, 'gear');
    b.own(leg(stay.angle, 0.6, 0.95, true), root, stay.axis, () => b.rod(INNER, [1.98, -0.9, 0.36], root, 0.026));
    b.rod({ mat: 'steel' }, [1.95, -0.09, -0.15], [1.95, 0.02, -0.15], 0.006);
    light(b, [side * 5.23, 0.1, -0.1].map((q, i) => (i ? q : Math.abs(q))) as unknown as V3, side > 0 ? 0xff3020 : 0x30e060, 0.03);
  });
  const post: V3 = [0, -0.12, -5.62], hub: V3 = [0, -0.47, -5.87];
  b.own(leg(-0.7, 0.15, 0.9, true), post, [1, 0, 0], () => { b.rod({ mat: 'steel' }, post, [0, -0.24, -5.7], 0.042); b.both(() => b.rod({ mat: 'steel' }, [0.075, -0.24, -5.7], [0.075, hub[1], hub[2]], 0.02)); b.box({ mat: 'steel' }, [0, -0.25, -5.7], [0.18, 0.07, 0.1]); wheel(b, hub, 0.195, 0.11); }, 'gear');
  pylon(b, 0, 0.36, -0.75, -0.56, -0.84, 0.17);
  b.store(2, 0, () => store(b, 'sc250', [0, -1.02, -0.2]));
  pitot(b, [-5.05, 0.08, 0.1], 0.72);
  b.rod({ mat: 'dark' }, [0, 0.97, -1.72], [0, 1.61, -5.89], 0.004, 0.004, 4);
  b.lathe({}, [[0.05, 0], [0.036, 0.03], [0.02, 0.08], [0.008, 0.16], [0, 0.165]], [0, 1.475, -5.885], [-Math.PI / 2, 0, 0], 12);
  b.prim(new THREE.TorusGeometry(0.1, 0.008, 6, 24), c(0x3a3e3d), [0, -0.57, -3.49], [0, 0.3, 0]);
  b.rod({ mat: 'dark' }, [0, -0.36, -4.12], [0, -0.64, -4.2], 0.006, 0.003, 5);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'veit', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.16, stick: [0, 0.175, -1.155], throttle: [0.304, 0.34, -1.216], pedal: [0.132, 0.06, -0.865] })] };
}

const PANEL = facing([0, 0.78, -1.5], 0.57, 0.335, 0.55);
function cockpit(b: AirBuilder, def: AirDef) {
  const dials: [Dial, x: number, y: number, r: number][] = [
    [DE.speed(def.vne), -0.205, 0.045, 0.039], [DE.horizon, -0.1025, 0.047, 0.045], [DE.climb, 0, 0.045, 0.039], [DE.compass, 0.1025, 0.045, 0.039], [DE.boost, 0.205, 0.045, 0.039],
    [DE.alt, -0.235, -0.052, 0.039], [DE.turn, -0.142, -0.052, 0.036], [DE.rounds('MG 151', 0, 780, 130), -0.047, -0.052, 0.036], [DE.rounds('MG 131', 1, 950, 190), 0.047, -0.052, 0.036], [DE.clock, 0.142, -0.052, 0.036], [DE.rpm, 0.235, -0.052, 0.039],
    [RADIAL.fuel, -0.085, -0.145, 0.029], [DE.oil, 0, -0.145, 0.029], [OIL_TEMP, 0.085, -0.145, 0.029],
  ];
  for (const [d, x, y, r] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  pane(b, [0, 0.757, -1.007], 0.079, 0.115);
  b.cabin = {
    id: 'fw190a8', shape: { fuselage: L.fuselage, glass, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.5, 0.85], 0.28),
  };
}
