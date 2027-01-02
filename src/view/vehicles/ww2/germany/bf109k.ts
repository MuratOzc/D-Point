import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { BF109_LINES as L } from '../../../../content/ww2/germany/bf109k.ts';
import { body, foilPoint, wing } from '../../../../content/air/lines.ts';
import { bodyBays, wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, mix, norm, type Style, sub, wingFace } from '../../air/build.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, c, controls, duct, light, pitot, pylon, seat, store } from '../../air/details.ts';
import { DE } from '../../air/dials.ts';
import { facing, gauge } from '../../air/panel.ts';
import { airscrew } from '../airscrew.ts';
import { tailFin } from '../usa/b29-parts.ts';
import { BULGE, bulge, ducts, exhausts, guns, HATCH, hatched, hood, legBay, mainGear, mainLeg, open, shoulders, tailGear, TROUGH, WAISTS } from './bf109k.parts.ts';

const BLACK: Style = { color: 0x1f2322 }, GREY = 0x4f5658, BAY = 0x8a9186, FRAME = c(0x434a47);
const glass = body([[-0.398, 0.4, 0.28, 0.218, 0.1, 2.4], [-0.583, 0.4, 0.3, 0.437, 0.1, 2.6], [-0.9, 0.4, 0.305, 0.437, 0.1, 2.6], [-1.5, 0.4, 0.305, 0.437, 0.1, 2.6], [-1.85, 0.4, 0.3, 0.432, 0.1, 2.6]]);
const spinner: [number, number][] = [[0, 0.385], [0.04, 0.383], [0.045, 0.372], [0.13, 0.332], [0.205, 0.265], [0.262, 0.184], [0.308, 0.08], [0.333, -0.02], [0.342, -0.12]];
const COOLER = body([[-0.66, -0.425, 0.335, 0.08, 0.13, 6, 6], [-0.85, -0.425, 0.34, 0.08, 0.135, 6, 6], [-1.115, -0.42, 0.34, 0.06, 0.13, 6, 6]], 0.9);
const GATE = body([[-1.125, -0.42, 0.335, 0.05, 0.126, 6, 6], [-1.4, -0.42, 0.335, 0.05, 0.09, 6, 6], [-1.56, -0.4, 0.33, 0.03, 0.06, 6, 6]], 0.9);
const TIP = wing([[4.4, 0.095, 0.228, 1.159, 0.11, 0], [4.62, 0.12, 0.175, 1.005, 0.108, 0], [4.75, 0.135, 0.108, 0.812, 0.106, 0], [4.84, 0.145, 0.034, 0.645, 0.105, 0], [4.91, 0.152, -0.05, 0.455, 0.1, 0], [4.96, 0.157, -0.13, 0.27, 0.1, 0], [4.985, 0.16, -0.2, 0.1, 0.1, 0]]);
const WING = [...wing([[0, -0.34, 0.5, 2.35, 0.11, 1.2], [0.33, -0.36, 0.49, 2.29, 0.128, 1.2], [0.5, -0.352, 0.48, 2.115, 0.142, 1.2]]), ...L.wing.slice(1, 3), ...TIP];
const STAB = wing([[0.05, 0.78, -5.11, 0.73, 0.1, 0, 0], [0.29, 0.78, -5.138, 0.947, 0.085, 0, 0], [1.25, 0.78, -5.26, 0.737, 0.08, 0, 0], [1.35, 0.78, -5.285, 0.685, 0.08, 0, 0], [1.43, 0.78, -5.345, 0.555, 0.08, 0, 0], [1.48, 0.78, -5.43, 0.37, 0.08, 0, 0], [1.5, 0.78, -5.53, 0.16, 0.08, 0, 0]]);
const HUB: V3 = [0, 0, 2.11], BLADE: [number, number][] = [[0.27, 0.15], [0.38, 0.24], [0.52, 0.315], [0.7, 0.335], [0.9, 0.325], [1.1, 0.29], [1.25, 0.25], [1.5, 0.185]];
const AERIAL: [V3, V3] = [[0, 0.835, -1.84], [0, 1.47, -5.43]], FLAP = { from: 0.53, to: 2.82, hinge: 0.755, gain: -0.65 };

function airframe(b: AirBuilder, g: ReturnType<typeof mainLeg>) {
  const tail = bodyBays(b, L.fuselage, [{ at: [-5.6, -5.16], over: [2.72, 3], open: -1.5 }, { at: [-5.6, -5.16], over: [3, 3.28], open: 1.5 }], BAY);
  const gun = (z: number, s: number) => z < TROUGH.z[1] && z > TROUGH.z[0] && Math.abs(s - 1) > 1 - TROUGH.s[1] && Math.abs(s - 1) < 1 - TROUGH.s[0];
  b.loft(L.fuselage, {
    surf: 'fuselage', capF: { mat: 'dark' }, seg: 15, ...tail.skin, cuts: [...HATCH.cuts, ...TROUGH.z, ...tail.skin.cuts!],
    sCuts: [...WAISTS, TROUGH.s[0], TROUGH.s[1], 2 - TROUGH.s[0], 2 - TROUGH.s[1], ...tail.skin.sCuts!],
    skip: (z, s) => s < 2 && (hatched(z, s) || gun(z, s)),
  });
  shoulders(b);
  tail.close();
  b.both(() => {
    const legs = legBay(b, WING, g, BAY, c(0x8f9fa3)), outer = wingBays(b, WING, [{ at: [1.5, 1.92], over: [0.05, 0.42], open: 1.55, to: 0.2, depth: 0.14 }], BAY);
    b.wing(WING, {
      surf: 'wing', cuts: [...legs.skin.cuts, ...outer.skin.cuts!, ...BULGE], chordCuts: legs.skin.chordCuts, bump: bulge,
      cell: (p, upper, ch) => legs.skin.cell(p, upper, ch) ?? outer.skin.cell!(p, upper, ch),
      controls: [{ name: 'flap', ...FLAP }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 2.86, to: 4.4, hinge: 0.79, gain: -0.34 }],
    });
    legs.close();
    outer.close();
    b.wing(STAB, { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.1, to: 1.3, hinge: 0.635, gain: 0.4 }] });
    b.loft(COOLER, { surf: 'radiator', seg: 8 });
    duct(b, COOLER, -0.66, 0.25, { shrink: 0.92, lipR: 0.012 });
    const at = (i: number) => mix(foilPoint(WING[i]!, FLAP.hinge, 1), foilPoint(WING[i]!, FLAP.hinge, -1), 0.5), [x, y, z] = norm(sub(at(4), at(2)));
    b.node('flap', at(2), b.mirrored ? [x, -y, -z] : [x, y, z], FLAP.gain, () => b.loft(GATE, { surf: 'radiator', seg: 8, capR: { mat: 'dark' }, capF: {} }));
  });
  tailFin(b, L.fin, -5.8, [0.22, 1.63], 0.006);
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(WING, 3.5, -0.42, 1), 'crossWhite', 0.8);
    b.mark(wingFace(WING, 3.5, -0.42, -1), 'cross', 0.82);
    b.mark(wingFace(WING, 1.7, -1.0, 1), 'nichtBetreten', 0.05);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -3.06, 0.16, s), 'crossWhite', 0.6);
    b.mark(bodySide(L.fuselage, -2.3, 0.14, s), 'seven', 0.5);
    b.mark(bodySide(L.fuselage, -3.84, 0.24, s, 0.02), 'bar', 0.1);
    b.mark(bodySide(L.fuselage, -4.95, 0.16, s), 'handHoch', 0.05);
    b.mark(finFace(L.fin, 1.2, -5.55, s), 'dataDe', 0.07);
  }
  b.mark(bodySide(L.fuselage, -1.72, 0.3, 1), 'sprit', 0.13);
  b.mark(bodySide(L.fuselage, -1.3, -0.1, 1), 'dataDe', 0.16);
}
export function buildBf109(def: AirDef): AirModel {
  const b = new AirBuilder(), g = mainLeg(def.gearHeight);
  airframe(b, g);
  markings(b);
  b.lathe(BLACK, [...spinner].reverse(), HUB, [0, 0, 0], 28, [BLACK, BLACK, BLACK, { color: 0xd9d8d0 }, BLACK, BLACK, BLACK, BLACK]);
  airscrew(b, HUB, { r: 1.5, blades: 3, chord: BLADE, twist: [58, 24], blade: 0x232a24, cuff: 0.075, round: 0.17 });
  barrel(b, def.weapons[0]!.muzzles[0]!, 0.026, 0.06);
  b.outer(() => {
    tub(b, L.fuselage, -0.42, -1.5, 0.45, GREY, { floor: -0.21 });
    b.loft(L.fuselage, { z0: -1.95, z1: -1.48, mat: 'decal', color: 0x454c4e, inside: true, offset: -0.012, step: 0.1, seg: 15, cuts: HATCH.cuts, range: [0, 2], skip: (z, _s, p) => open(z, p[1] - 0.03) });
    b.poly([[0.31, 0.38, -1.48], [-0.31, 0.38, -1.48], [-0.31, 0.38, -1.95], [0.31, 0.38, -1.95]], [0, 9, -1.7], c(0x3b4043));
    hood(b, FRAME);
    seat(b, [0, -0.22, -1.18], { h: 0.84 });
    controls(b, [[0, -0.17, -0.87], [0, 0.17, -0.855]], [[0.318, 0.035, -0.93], [0.289, 0.2, -0.93]]);
    b.box(c(0x3b4043), [0, 0.42, -1.63], [0.34, 0.74, 0.015], [-0.12, 0, 0]);
    b.box(c(0x141514), [0, 0.46, -0.62], [0.48, 0.15, 0.2]);
    reflector(b, [0, 0.66, -0.71]);
  });
  ducts(b);
  guns(b, def.weapons[1]!.muzzles[0]!);
  b.both(() => { exhausts(b); mainGear(b, g); });
  tailGear(b);
  pylon(b, 0, 0.42, -0.55, -0.42, -0.69, 0.14);
  b.store(2, 0, () => store(b, 'sc250', [0, -0.88, -0.05]));
  light(b, [4.95, 0.155, -0.06], 0xff3020, 0.026);
  light(b, [-4.95, 0.155, -0.06], 0x30e060, 0.026);
  pitot(b, [4.2, 0.03, 0.1], 0.5);
  b.rod({ mat: 'steel' }, [2.1, -0.2, -0.75], [2.1, -0.75, -0.78], 0.009, 0.005);
  b.rod({ mat: 'steel' }, [0, -0.39, -2.32], [0, -0.6, -2.52], 0.008, 0.005);
  b.rod({ mat: 'steel' }, [0, 0.79, -2.51], [0, 0.84, -2.51], 0.02, 0.014);
  b.tube({ mat: 'steel' }, Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * 0.1, 0.94 + Math.sin(a) * 0.1, -2.51]; }), 0.009, 6);
  b.rod({ mat: 'steel' }, AERIAL[0], AERIAL[1], 0.0025, 0.0025, 5);
  for (const k of [0.02, 0.97]) b.sphere(c(0xb9b6a8), mix(...AERIAL, k), 0.011, [1, 1, 2.4], 8);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'brandt', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.2, stick: [0, 0.11, -0.855], throttle: [0.289, 0.195, -0.93], pedal: [0.165, 0.068, -0.51] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const { s, o } = facing(def.cockpit, 0.5, 0.35, 0.6), rows = [[DE.alt, DE.speed(def.vne), DE.horizon, DE.compass, DE.climb], [DE.turn, DE.boost, DE.clock, DE.rpm, DE.coolant], [DE.fuel, DE.rounds('MK 108', 0, 65, 13), DE.rounds('MG 131', 1, 600, 100), DE.oil]];
  const dials = rows.flatMap((row, j) => row.map((d, i): [typeof d, x: number, y: number, r: number] => [d, (i - (row.length - 1) / 2) * 0.09, 0.086 - j * 0.088, 0.037]));
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  pane(b, [0, 0.695, -0.69], 0.079, 0.115);
  b.cabin = {
    id: 'bf109k', shape: { fuselage: L.fuselage, glass, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.5, 0.85], 0.28),
  };
}
