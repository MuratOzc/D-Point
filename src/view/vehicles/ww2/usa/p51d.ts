import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import { P51_LINES as L } from '../../../../content/ww2/usa/p51d.ts';
import { body, fin, wing } from '../../../../content/air/lines.ts';
import { AirBuilder, type AirModel, bodyRim, bodySide, finFace, foilRim, roundTip, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { gearLever, hands } from '../../air/moves.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { type Dial, US } from '../../air/dials.ts';
import { leg, swing } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const NOSE: Style = { color: 0x8c1f1c };
const GREEN = 0x5d6b3c, WELL = c(0x7d8450);
const glass = body([[0.76, 0.42, 0.25, 0.145, 0.1], [0.5, 0.42, 0.31, 0.36, 0.1], [0.2, 0.42, 0.345, 0.575, 0.1], [0, 0.42, 0.357, 0.645, 0.1], [-0.35, 0.42, 0.363, 0.69, 0.1], [-0.8, 0.42, 0.355, 0.665, 0.1], [-1.25, 0.42, 0.325, 0.54, 0.1], [-1.7, 0.42, 0.265, 0.36, 0.1], [-2.1, 0.42, 0.17, 0.19, 0.1]]);
const FRAMES: CanopySpec = { bows: [[0.17, 0.05, -0.05], [0.71, 0.04]], rails: [[0.68, 0.035, 0.18, 0.72]], sill: 0.06 };
const CHIN = body([[2.965, -0.43, 0.165, 0.06, 0.07, 2.4], [2.6, -0.44, 0.21, 0.1, 0.095, 2.4], [2, -0.48, 0.2, 0.1, 0.085], [1.45, -0.54, 0.1, 0.05, 0.04]]);
const WING = [...wing([[0, -0.5, 1.02, 3.35, 0.19, 1], [0.52, -0.49, 0.98, 3.05, 0.165, 1]]), ...roundTip(L.wing, 1, 0.55, 0.45).slice(1)];
const WELL_X = [0.3, 0.98, 1.95] as const, WELL_C = [0.08, 0.31] as const, TAIL_Z = [-4.36, -3.62] as const;

function airframe(b: AirBuilder) {
  const tail = [2.8, 3.2].map((s, i) => { const h = bodyRim(L.fuselage, -4, -3.9, s, s + 0.01)[0]; return b.door(swing(i ? -1.5 : 1.5, 0, 0.3), h, [0, 0, 1]); });
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [2.62, 0.62, 0.42, -1.2, ...TAIL_Z], sCuts: [2.8, 3, 3.2], capF: { mat: 'dark' }, seg: 14,
    skip: (z, s) => z < 0.42 && z > -1.2 && s > 0.52 && s < 1.48,
    cell: (z, s) => (z > TAIL_Z[0] && z < TAIL_Z[1] && s > 2.8 && s < 3.2 ? tail[s < 3 ? 0 : 1] : null),
  });
  for (const d of tail) b.lining(d, 0.008, 0x7d8450);
  b.well(bodyRim(L.fuselage, ...TAIL_Z, 2.8, 3.2), [0, 0.26, 0], WELL);
  b.loft(L.scoop, { surf: 'scoop', seg: 10 });
  b.loft(CHIN, { seg: 7, paint: (z) => (z > 2.62 ? NOSE : null) });
  duct(b, CHIN, 2.965, 0.3, { shrink: 0.88, lipR: 0.012, lip: NOSE });
  b.both(() => {
    const [x0, x1, x2] = WELL_X, rim = foilRim(WING, x0, x2, ...WELL_C, -1), hinge = rim[0];
    const inner = b.door(swing(-1.35, 0, 0.18, 0.88, 1), hinge, [0, 0, 1]), outer = b.door(swing(1.62, 0.1, 0.9), [x2 - 0.05, -0.47, 0.1], [0, 0, 1]);
    b.wing(WING, {
      surf: 'wing', cuts: [x0, x1, x2], chordCuts: [...WELL_C], cell: (p, upper, ch) => (!upper && p[0] > x0 && p[0] < x2 && ch > WELL_C[0] && ch < WELL_C[1] ? (p[0] < x1 ? inner : outer) : null),
      controls: [{ name: 'flap', from: 0.75, to: 3.38, hinge: 0.76, gain: -0.7 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.45, to: 5.35, hinge: 0.78, gain: -0.32 }],
    });
    for (const d of [inner, outer]) b.lining(d, 0.012, 0x7d8450);
    b.well(rim, [0, 0.2, 0], WELL, c(0x656c42));
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.5), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.12, to: 1.84, hinge: 0.68, gain: 0.4 }] });
  });
  b.wing(roundTip(L.fin, 1, 0.6, 0.45), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: 0.26, to: 1.5, hinge: 0.62, gain: 0.45 }] });
  b.wing(fin([[0, 0.3, -2.7, 2.2, 0.05], [0, 0.56, -3.5, 1.5, 0.05], [0, 0.95, -4.55, 0.7, 0.06]]), { surf: 'fillet', axis: 1, seg: 8 });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 4.02, -0.3, 1), 'usaf44', 0.86);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 4.02, -0.3, -1), 'usaf44', 0.86); });
  b.mark(wingFace(L.wing, 1.95, -1.12, 1), 'noStep', 0.055);
  b.mark(wingFace(L.wing, 1.4, -0.42, 1), 'fuelUs', 0.12, { at: [0.22, 0] });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -2.86, 0.06, s, -0.02), 'usaf44', 0.52);
    b.mark(bodySide(L.fuselage, -1.66, 0.13, s), 'hl', 0.5);
    b.mark(bodySide(L.fuselage, -3.74, 0.11, s, -0.03), 'p', 0.42);
    b.mark(finFace(L.fin, 0.74, -4.8, s), 'serial51', 0.135);
    b.mark(bodySide(L.fuselage, 2.3, -0.02, s), 'dataMod', 0.08);
  }
  b.mark(bodySide(L.fuselage, 0.72, 0.03, 1), 'missLark', 0.17);
  b.mark(bodySide(L.fuselage, 0.2, 0.32, 1), 'kills', 0.075);
  b.mark(bodySide(L.fuselage, 0.12, 0.2, 1), 'dataUs', 0.1);
}
export function buildP51(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  duct(b, L.scoop, -0.42, 0.5, { shrink: 0.9, lipR: 0.03 });
  duct(b, L.scoop, -3.3, 0.3, { front: false, shrink: 0.9 });
  propeller(b, [0, 0.02, 2.98], {
    r: 1.7, blades: 4, chord: 0.27, root: 0.3, twist: [54, 22], tip: 0xc9a12c, square: true,
    spinner: [[0, 0.6], [0.05, 0.585], [0.13, 0.52], [0.22, 0.4], [0.3, 0.22], [0.35, 0.06], [0.365, 0], [0.362, -0.06]], spinStyle: NOSE,
  });
  b.outer(() => {
    tub(b, L.fuselage, 0.42, -1.2, 0.52, GREEN);
    canopy(b, glass, FRAMES);
    seat(b, [0, -0.09, -0.41], { h: 0.88, lean: -0.1 });
    controls(b, [[0, -0.118, -0.15], [0, 0.325, -0.13]], [[0.309, 0.24, -0.095], [0.309, 0.36, -0.095]]);
    b.box(c(0x3a3c36), [0, 0.42, -1], [0.44, 0.85, 0.02], [-0.1, 0, 0]);
    b.box(c(0x141514), [0, 0.52, 0.26], [0.6, 0.12, 0.2]);
    reflector(b, [0, 0.8, 0.16]);
  });
  b.box(c(0x222422), [0, 0.42, -1.45], [0.4, 0.2, 0.5]);
  b.rod({ mat: 'steel' }, [0, 0.5, -2.2], [0, 1.02, -2.32], 0.012, 0.005);
  b.both((side) => {
    for (let i = 0; i < 6; i++) b.tube(c(0x4a3a30, HOT.soot), [[0.38, 0.2, 2.42 - i * 0.2], [0.45, 0.2, 2.4 - i * 0.2], [0.485, 0.195, 2.31 - i * 0.2]], 0.036, 8);
    b.box({ mat: 'decal', color: 0x77797a }, [0.428, 0.2, 1.9], [0.03, 0.13, 1.3]);
    for (const m of def.weapons[0].muzzles.filter((q) => q[0] > 0)) barrel(b, m, 0.021, 0.32);
    pylon(b, 1.95, 0.35, -0.55, -0.4, -0.62);
    b.store(1, side > 0 ? 0 : 1, () => store(b, 'm64', [1.95, -0.8, -0.05]));
    def.weapons[2].muzzles.filter((q) => q[0] > 0).forEach((m, i) => {
      for (const z of [0.25, -0.3]) b.rod({ mat: 'steel' }, [m[0], m[1] + 0.06, m[2] + z], [m[0], m[1] + 0.3, m[2] + z], 0.014, 0.02);
      b.store(2, i * 2 + (side > 0 ? 0 : 1), () => store(b, 'hvar', m));
    });
    b.own(leg(-1.52), [1.9, -0.43, 0.12], [0, 0, 1], () => gearLeg(b, [1.9, -0.43, 0.12], [1.73, 0.34 - def.gearHeight, 0.24], 0.34, 0.2, { inset: -0.18 }), 'gear');
  });
  b.own(leg(-1.25, 0.2, 0.9), [0, 0.02, -3.82], [1, 0, 0], () => { b.rod({ mat: 'steel' }, [0, 0, -3.82], [0, -0.42, -4.02], 0.034); b.both(() => b.rod({ mat: 'steel' }, [0.075, -0.4, -4.01], [0.075, -0.62, -4.12], 0.014)); b.box({ mat: 'steel' }, [0, -0.4, -4.01], [0.18, 0.05, 0.06]); wheel(b, [0, -0.62, -4.12], 0.16, 0.1); }, 'gear');
  light(b, [5.62, -0.02, -0.15], 0xff3020);
  light(b, [-5.62, -0.02, -0.15], 0x30e060);
  light(b, [0, 0.35, -6.0], 0xf4f0e0, 0.025);
  pitot(b, [-4.4, -0.32, 0.3], 0.75);
  b.rod({ mat: 'steel' }, [-4.4, -0.14, 0.05], [-4.4, -0.32, 0.12], 0.014);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'flyer', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.27, -0.13], throttle: [0.309, 0.35, -0.095], pedal: [0.135, 0.098, 0.3] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.62, 0.4, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [US.g, -0.184, 0.13, 0.034], [US.clock, -0.103, 0.139, 0.032], [US.suction, 0.103, 0.139, 0.032], [US.boost, 0.184, 0.13, 0.034],
    [US.speed(def.vne), -0.27, 0.026, 0.044], [US.gyro, -0.121, 0.007, 0.044], [US.horizon, 0.02, 0.007, 0.05], [US.coolant, 0.163, 0.033, 0.03], [US.rpm(3000), 0.266, 0.026, 0.044],
    [US.alt, -0.27, -0.094, 0.044], [US.turn, -0.126, -0.143, 0.043], [US.climb, 0.02, -0.143, 0.043], [US.oilTemp, 0.163, -0.057, 0.03], [US.fuel(269, 50), 0.146, -0.147, 0.036], [US.oil, 0.262, -0.094, 0.041],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.858, 0.27], 0.1, 0.1);
  b.cabin = {
    id: 'p51d', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.2, 0.22, [-0.55, 0.95], 0.28), gear: gearLever(-0.35, 0.7) },
  };
}
