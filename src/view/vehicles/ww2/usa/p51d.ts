import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { P51_LINES as L } from '../../../../content/ww2/usa/p51d.ts';
import { body, fin, wing } from '../../../../content/air/lines.ts';
import { AirBuilder, type AirModel, bodyRim, bodySide, finFace, type Style, wingFace } from '../../air/build.ts';
import { wingBays } from '../../air/bays.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { gearLever, hands } from '../../air/moves.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, light, pitot, pylon, seat, store } from '../../air/details.ts';
import { type Dial, US } from '../../air/dials.ts';
import { swing } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';
import { airscrew } from '../airscrew.ts';
import { exhausts, mainGear, mainLeg, radiatorDoor, tailGear } from './p51d.parts.ts';

const NOSE: Style = { color: 0x8c1f1c };
const GREEN = 0x5d6b3c, WELL = c(0x7d8450);
const glass = body([
  [0.04, 0.42, 0.2, 0.16, 0.1, 3], [-0.02, 0.42, 0.31, 0.2, 0.1, 3], [-0.1, 0.42, 0.348, 0.265, 0.1, 3], [-0.28, 0.42, 0.372, 0.378, 0.1, 2.9], [-0.43, 0.42, 0.384, 0.462, 0.1, 2.5], [-0.62, 0.42, 0.392, 0.507, 0.1, 2.25],
  [-0.9, 0.42, 0.39, 0.52, 0.1, 2.1], [-1.3, 0.42, 0.365, 0.483, 0.1, 2.1], [-1.65, 0.42, 0.322, 0.408, 0.1, 2.1], [-2, 0.42, 0.25, 0.302, 0.1, 2.1], [-2.24, 0.42, 0.165, 0.217, 0.1, 2.1], [-2.38, 0.42, 0.08, 0.17, 0.1],
]);
const FRAMES: CanopySpec = { bows: [[-0.43, 0.055, 0.1], [-0.005, 0.03]], rails: [[0.66, 0.035, -0.43, -0.02]], sill: 0.07 };
const CHIN = body([[2.62, -0.475, 0.17, 0.065, 0.085, 2.4], [2.35, -0.485, 0.225, 0.1, 0.125, 2.4], [2, -0.52, 0.225, 0.1, 0.125], [1.5, -0.58, 0.16, 0.08, 0.1], [1.15, -0.62, 0.06, 0.04, 0.05]]);
const TIP = wing([[5.24, -0.095, 0.241, 1.287, 0.118, -1], [5.44, -0.078, 0.203, 1.21, 0.1, -1], [5.51, -0.072, 0.175, 0.95, 0.1, -1], [5.57, -0.067, 0.13, 0.64, 0.1, -1], [5.615, -0.063, 0.07, 0.36, 0.1, -1], [5.64, -0.061, 0, 0.14, 0.1, -1]]);
const WING = [...wing([[0, -0.52, 0.8, 3.1, 0.155, 1], [0.42, -0.505, 0.75, 2.93, 0.145, 1], [0.5, -0.495, 0.67, 2.72, 0.152, 1]]), ...L.wing.slice(1, 4), ...TIP];
const STAB = wing([[0.06, 0.33, -4.56, 1.31, 0.1, 0, 0], [1.67, 0.33, -4.92, 0.8, 0.09, 0, 0], [1.8, 0.33, -4.965, 0.735, 0.085, 0, 0], [1.9, 0.33, -5.03, 0.64, 0.08, 0, 0], [1.965, 0.33, -5.105, 0.49, 0.08, 0, 0], [2, 0.33, -5.2, 0.28, 0.08, 0, 0]]);
const STRAKE = fin([[0, 0.38, -3.55, 2, 0.05], [0, 0.52, -3.85, 1.75, 0.05], [0, 0.62, -4.27, 1.33, 0.06], [0, 0.71, -4.66, 0.94, 0.075], [0, 0.79, -4.95, 0.65, 0.1], [0, 0.87, -5.07, 0.5, 0.12], [0, 0.97, -5.13, 0.4, 0.12]]);
const HUB: V3 = [0, 0.01, 2.81], SPINNER: [number, number][] = [[0, 0.535], [0.07, 0.522], [0.132, 0.482], [0.192, 0.412], [0.248, 0.318], [0.298, 0.198], [0.337, 0.06], [0.36, -0.055], [0.371, -0.125], [0.35, -0.135]];
const BLADE: [number, number][] = [[0.3, 0.27], [0.45, 0.285], [0.69, 0.285], [0.73, 0.295], [1, 0.31], [1.25, 0.295], [1.45, 0.268], [1.7, 0.225]];
const TAIL_Z = [-4.55, -3.92] as const, HATCH = [-2.15, -0.02] as const;

function airframe(b: AirBuilder, g: ReturnType<typeof mainLeg>) {
  const tail = [2.8, 3.2].map((s, i) => { const h = bodyRim(L.fuselage, -4.2, -4.1, s, s + 0.01)[0]; return b.door(swing(i ? -1.5 : 1.5, 0, 0.3), h, [0, 0, 1]); });
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [2.62, ...HATCH, ...TAIL_Z], sCuts: [2.8, 3, 3.2], capF: { mat: 'dark' }, seg: 14,
    skip: (z, s) => z < HATCH[1] && z > HATCH[0] && s > 0.52 && s < 1.48,
    cell: (z, s) => (z > TAIL_Z[0] && z < TAIL_Z[1] && s > 2.8 && s < 3.2 ? tail[s < 3 ? 0 : 1] : null),
  });
  for (const d of tail) b.lining(d, 0.008, 0x7d8450);
  b.well(bodyRim(L.fuselage, ...TAIL_Z, 2.8, 3.2), [0, 0.2, 0], WELL);
  b.loft(L.scoop, { surf: 'scoop', seg: 10 });
  b.loft(CHIN, { seg: 7, paint: (z) => (z > 2.5 ? NOSE : null) });
  duct(b, CHIN, 2.62, 0.3, { shrink: 0.88, lipR: 0.012, lip: NOSE });
  b.both(() => {
    const bays = wingBays(b, WING, [
      { at: [0.3, 0.86], over: [0.05, 0.31], open: -1.4, to: 0.18, depth: 0.17 },
      { at: [0.86, 1.92], over: [0.05, 0.2], open: -g.angle, from: 0.15, to: 0.9, carried: { pivot: g.top, axis: g.axis }, depth: 0.13 },
    ], 0x7d8450);
    b.wing(WING, {
      surf: 'wing', ...bays.skin,
      controls: [{ name: 'flap', from: 0.64, to: 3.36, hinge: 0.8, gain: -0.7 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.42, to: 5.4, hinge: 0.84, gain: -0.32 }],
    });
    bays.close();
    b.wing(STAB, { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 1.86, hinge: 0.64, gain: 0.4 }] });
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: -0.14, to: 1.7, hinge: 0.585, gain: 0.45 }] });
  b.wing(STRAKE, { surf: 'fillet', axis: 1, seg: 8 });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 4.02, -0.42, 1), 'usaf44', 0.86);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 4.02, -0.42, -1), 'usaf44', 0.86); });
  b.mark(wingFace(L.wing, 1.95, -1.25, 1), 'noStep', 0.055);
  b.mark(wingFace(L.wing, 1.4, -0.42, 1), 'fuelUs', 0.12, { at: [0.22, 0] });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -2.86, 0.06, s, -0.02), 'usaf44', 0.52);
    b.mark(bodySide(L.fuselage, -1.5, 0.05, s), 'hl', 0.5);
    b.mark(bodySide(L.fuselage, -3.72, 0.1, s, -0.03), 'p', 0.42);
    b.mark(finFace(L.fin, 0.82, -5.62, s), 'serial51', 0.135);
    b.mark(bodySide(L.fuselage, 2.3, -0.02, s), 'dataMod', 0.08);
  }
  b.mark(bodySide(L.fuselage, 0.82, -0.06, 1), 'missLark', 0.17);
  b.mark(bodySide(L.fuselage, -0.72, 0.24, 1), 'kills', 0.075);
  b.mark(bodySide(L.fuselage, 0.12, 0.1, 1), 'dataUs', 0.1);
}
export function buildP51(def: AirDef): AirModel {
  const b = new AirBuilder();
  const g = mainLeg(def.gearHeight);
  airframe(b, g);
  markings(b);
  duct(b, L.scoop, -0.62, 0.5, { shrink: 0.9, lipR: 0.03 });
  radiatorDoor(b);
  b.lathe(NOSE, [...SPINNER].reverse(), HUB, [0, 0, 0], 28);
  airscrew(b, HUB, { r: 1.7, blades: 4, chord: BLADE, twist: [56, 24], blade: 0x1c1d1e, tip: 0xc9a12c, tipFrom: 0.934, round: 0.115 });
  b.outer(() => {
    tub(b, L.fuselage, HATCH[1], HATCH[0], 0.52, GREEN, { floor: -0.32 });
    canopy(b, glass, FRAMES);
    seat(b, [0, -0.2, -0.76], { h: 0.9, lean: -0.1 });
    controls(b, [[0, -0.3, -0.5], [0, 0.215, -0.48]], [[0.309, 0.13, -0.445], [0.309, 0.25, -0.445]]);
    b.box(c(0x3a3c36), [0, 0.3, -1.33], [0.44, 0.86, 0.02], [-0.1, 0, 0]);
    b.box(c(0x141514), [0, 0.5, -0.16], [0.56, 0.12, 0.2]);
    reflector(b, [0, 0.725, -0.33]);
  });
  b.poly([[0.35, 0.4, -1.35], [-0.35, 0.4, -1.35], [-0.285, 0.43, -2.15], [0.285, 0.43, -2.15]], [0, 2, -1.7], c(0x3f4831));
  b.box(c(0x222422), [0, 0.47, -1.72], [0.34, 0.13, 0.4]);
  b.rod({ mat: 'steel' }, [0, 0.5, -3.48], [0, 1.07, -3.52], 0.018, 0.007);
  tailGear(b);
  b.both((side) => {
    exhausts(b);
    for (const m of def.weapons[0].muzzles.filter((q) => q[0] > 0)) barrel(b, m, 0.021, 0.2);
    pylon(b, 2.33, 0.22, -0.5, -0.42, -0.68);
    b.store(1, side > 0 ? 0 : 1, () => store(b, 'm64', [2.33, -0.86, -0.15]));
    def.weapons[2].muzzles.filter((q) => q[0] > 0).forEach((m, i) => {
      for (const z of [0.25, -0.3]) b.rod({ mat: 'steel' }, [m[0], m[1] + 0.06, m[2] + z], [m[0], m[1] + 0.3, m[2] + z], 0.014, 0.02);
      b.store(2, i * 2 + (side > 0 ? 0 : 1), () => store(b, 'hvar', m));
    });
    mainGear(b, g);
  });
  light(b, [5.63, -0.065, -0.06], 0xff3020);
  light(b, [-5.63, -0.065, -0.06], 0x30e060);
  light(b, [0, 0.9, -6.35], 0xf4f0e0, 0.025);
  pitot(b, [-4.4, -0.36, 0.05], 0.48);
  b.rod({ mat: 'steel' }, [-4.4, -0.2, 0], [-4.4, -0.36, 0.06], 0.014);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'flyer', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.16, -0.48], throttle: [0.309, 0.24, -0.445], pedal: [0.135, 0.01, -0.05] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.62, 0.35, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [US.g, -0.184, 0.13, 0.034], [US.clock, -0.103, 0.139, 0.032], [US.suction, 0.103, 0.139, 0.032], [US.boost, 0.184, 0.13, 0.034],
    [US.speed(def.vne), -0.27, 0.026, 0.044], [US.gyro, -0.121, 0.007, 0.044], [US.horizon, 0.02, 0.007, 0.05], [US.coolant, 0.163, 0.033, 0.03], [US.rpm(3000), 0.266, 0.026, 0.044],
    [US.alt, -0.27, -0.094, 0.044], [US.turn, -0.126, -0.143, 0.043], [US.climb, 0.02, -0.143, 0.043], [US.oilTemp, 0.163, -0.057, 0.03], [US.fuel(269, 50), 0.146, -0.147, 0.036], [US.oil, 0.262, -0.094, 0.041],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.748, -0.33], 0.1, 0.1);
  b.cabin = {
    id: 'p51d', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.2, 0.22, [-0.55, 0.95], 0.28), gear: gearLever(-0.35, 0.7) },
  };
}
