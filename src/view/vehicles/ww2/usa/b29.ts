import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { B29_LINES as L } from '../../../../content/ww2/usa/b29.ts';
import { body, fin, secAt, secPoint, wing, type Body } from '../../../../content/air/lines.ts';
import { type Bay, bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, ringAngle, roundTip, sub, wingFace } from '../../air/build.ts';
import { tub } from '../../air/cockpit.ts';
import { barrel, c, duct, gearLeg, HOT, light, pitot, propeller, rectShape, seat, store } from '../../air/details.ts';
import { type Dial, US } from '../../air/dials.ts';
import { fold, leg, racked } from '../../air/live.ts';
import { CROUCHED, holding, onWheel, sitter } from '../../../men/seats.ts';
import type { Seat } from '../../../men/man.ts';
import { facing, gauge } from '../../air/panel.ts';

const GREEN = 0x59633f, BAY = 0x838a5c, FRAME = 8.56, TAU = Math.PI * 2;
const NACELLES: [Body, V3, string][] = [[L.inner, [4.35, 0.5, 5.35], 'inner'], [L.outer, [8.7, 0.86, 4.75], 'outer']];
const HOLDS: [number, number][] = [[2.1, 5.4], [-4.9, -1.5]];
const solidNose = (z: number, s: number) => z < 9.72 && s > 2.45 && s < 3.55;

function airframe(b: AirBuilder): void {
  const nose = bodyBays(b, L.fuselage, [{ at: [7.16, 8.5], over: [2.76, 3], open: -1.5, depth: 0.62 }, { at: [7.16, 8.5], over: [3, 3.24], open: 1.5, depth: 0.62 }, ...HOLDS.flatMap((at) => [{ at, over: [2.55, 3], open: -1.35, depth: 0.9, bombs: true }, { at, over: [3, 3.45], open: 1.35, depth: 0.9, bombs: true }] as Bay[])], BAY);
  b.loft(L.fuselage, { surf: 'fuselage', z1: FRAME, seg: 12, step: 0.8, ...nose.skin, cuts: [-18.4, ...nose.skin.cuts!], skip: (z, s) => z < -18.4 && z > -18.95 && s > 0.3 && s < 1.7 });
  nose.close();
  b.loft(L.fuselage, { surf: 'fuselage', z0: FRAME, z1: 9.72, seg: 15, skip: (z, s) => !solidNose(z, s) });
  b.both(() => {
    b.wing([...wing([[0.6, 0.38, 2.1, 5.7, 0.23, 3], [1.5, 0.45, 2, 5.15, 0.2, 3]]), ...roundTip(L.wing, 2, 0.4, 0.6).slice(1)], {
      surf: 'wing', step: 2.4, seg: 11,
      controls: [{ name: 'flap', from: 1.75, to: 11.4, hinge: 0.76, gain: -0.6 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 13, to: 20.4, hinge: 0.78, gain: -0.3 }],
    });
    b.wing(roundTip(L.tailplane, 2, 0.5, 0.7), { surf: 'tailplane', step: 1.4, seg: 9, controls: [{ name: 'elevator', from: 0.55, to: 5.6, hinge: 0.66, gain: 0.35 }] });
    const main = bodyBays(b, L.inner, [{ at: [0.2, 3.85], over: [2.5, 3], open: -1.45, depth: 0.8 }, { at: [0.2, 3.85], over: [3, 3.5], open: 1.45, depth: 0.8 }], BAY);
    b.loft(L.inner, { surf: 'inner', seg: 8, step: 1.2, ...main.skin, cuts: [4.23, ...main.skin.cuts!] });
    main.close();
    b.loft(L.outer, { surf: 'outer', seg: 8, step: 1.2, cuts: [3.63] });
  });
  b.wing(roundTip(L.fin, 2, 0.55, 0.7), { surf: 'fin', axis: 1, step: 0.6, seg: 14, controls: [{ name: 'rudder', from: 1.2, to: 5.4, hinge: 0.66, gain: 0.35 }] });
  b.wing(fin([[0, 0.9, -8.6, 9, 0.03], [0, 1.5, -10.6, 6.5, 0.04], [0, 2.1, -12.4, 4.2, 0.05], [0, 2.9, -14.2, 2, 0.05]]), { surf: 'fillet', axis: 1, seg: 8, step: 0.5 });
}
function noseFrames(b: AirBuilder) {
  const depth = 0.03;
  for (const [z, w] of [[FRAME + 0.03, 0.09], [9.18, 0.045], [9.72, 0.05], [10.14, 0.04], [10.42, 0.035]] as const) b.bow(L.fuselage, z, w, { range: z < 9.7 ? [-0.55, 2.55] : [0, 4], depth, seg: 12 });
  for (let i = 0; i < 12; i++) {
    const s = i / 3;
    b.rail(L.fuselage, s, s > 2.4 && s < 3.6 ? 9.72 : FRAME, i % 3 === 0 ? 10.56 : 10.42, 0.04, { depth, step: 0.16 });
  }
}
function engine(b: AirBuilder, n: Body, p: V3) {
  const [x, y, z] = p;
  duct(b, n, z, 0.75, { shrink: 0.88, lipR: 0.05 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    b.rod({ mat: 'steel' }, [x + Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, z - 0.34], [x + Math.cos(a) * 0.56, y + Math.sin(a) * 0.56, z - 0.34], 0.1, 0.09, 9);
    b.rod(c(0x26282a), [x + Math.cos(a) * 0.54, y + Math.sin(a) * 0.54, z - 0.3], [x + Math.cos(a) * 0.6, y + Math.sin(a) * 0.6, z - 0.3], 0.07, 0.05, 6);
  }
  b.lathe(c(0x5b6064), [[0.3, -0.35], [0.28, -0.1], [0.19, 0.08], [0.15, 0.2], [0, 0.2]], [x, y, z - 0.12], [0, 0, 0], 20);
  propeller(b, [x, y, z + 0.16], { r: 2.52, blades: 4, chord: 0.38, root: 0.16, hub: true, twist: [54, 20], tip: 0xc9a12c, square: true });
  for (let i = 0; i < 14; i++) {
    const s0 = -0.75 + (i / 14) * 3.5, s1 = s0 + 0.23, zz = z - 1.16, a = secAt(n, zz), e = secAt(n, zz - 0.26);
    const q = [secPoint(a, ringAngle(a, s0)), secPoint(a, ringAngle(a, s1)), secPoint(e, ringAngle(e, s1)), secPoint(e, ringAngle(e, s0))];
    const out = (v: V3, k: number): V3 => [x + (v[0] - x) * k, y + (v[1] - y) * k, v[2]];
    b.slab([out(q[0]!, 1.006), out(q[1]!, 1.006), out(q[2]!, 1.05), out(q[3]!, 1.05)], 0.012);
  }
  b.tube(c(0x4a3a30, HOT.soot), [[x + 0.66, y - 0.25, z - 1.9], [x + 0.8, y - 0.3, z - 2.05], [x + 0.82, y - 0.3, z - 2.3]], 0.1, 10);
}
function turret(b: AirBuilder, p: V3, up: 1 | -1, dir: 1 | -1, guns: number) {
  const [x, y, z] = p, r = 0.52;
  b.lathe({}, up > 0 ? [[r * 1.12, -0.04], [r * 1.05, 0.05], [r * 0.98, 0.16], [r * 0.8, 0.28], [r * 0.45, 0.36], [0, 0.38]] : [[r * 1.12, -0.04], [r * 1.05, 0.05], [r * 0.98, 0.16], [r * 0.8, 0.28], [r * 0.45, 0.36], [0, 0.38]], [x, y, z], [up > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0], 28);
  for (let i = 0; i < guns; i++) {
    const gx = x + (guns === 4 ? [-0.33, -0.12, 0.12, 0.33][i] : [-0.14, 0.14][i]), gy = y + up * 0.19;
    b.box({ mat: 'dark' }, [gx, gy, z + dir * 0.44], [0.09, 0.16, 0.18]);
    b.rod({ mat: 'steel' }, [gx, gy, z + dir * 0.4], [gx, gy, z + dir * 1.15], 0.032, 0.03, 10);
    b.rod({ mat: 'steel' }, [gx, gy, z + dir * 1.1], [gx, gy, z + dir * 1.45], 0.017, 0.017, 8);
  }
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 15, -1.2, 1), 'usaf44', 1.95, { lift: 0.012 });
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 15, -1.2, -1), 'usaf44', 1.95, { lift: 0.012 }); });
  b.both(() => b.mark(wingFace(L.wing, 6.5, -1.4, 1), 'noStep', 0.1, { lift: 0.01 }));
  b.outer(() => {
    for (const s of [1, -1] as const) {
      b.mark(bodySide(L.fuselage, -9.8, 0.25, s), 'usaf44', 1.2, { lift: 0.01 });
      b.mark(finFace(L.fin, 3.7, -17, s), 'squareH', 1.9, { lift: 0.01 });
      b.mark(finFace(L.fin, 2.2, -17, s), 'serial29', 0.44, { lift: 0.01 });
      b.mark(bodySide(L.fuselage, 7, -0.42, s), 'nose29', 0.62, { lift: 0.008 });
      b.mark(bodySide(L.fuselage, 8.05, -0.62, s), 'dataB29', 0.13, { lift: 0.006 });
    }
    b.mark(bodySide(L.fuselage, 7.05, 0.09, 1), 'nightFerry', 0.24, { lift: 0.008 });
  });
  b.both(() => { for (const z of [7.95, 7.35]) b.decal(bodySide(L.fuselage, z, 0.45, 1), [{ ...rectShape(0, 0, 0.42, 0.36, 0x141c20), a: 0 }], 1, 0.006); });
}
const YOKE = { stick: (s: VehicleState): V3 => [-s.stick.x * 0.14, 0, 0], wheel: (s: VehicleState): V3 => [0, 0, s.stick.z * 1.1] };
const FLOOR = -0.52, HIPS: V3 = [-0.62, -0.165, 7.965], WHEEL: V3 = [-0.62, -0.005, 8.56];
const flying = (x: number): Seat['pose'] => {
  const rim = (a: number): V3 => [WHEEL[0] - HIPS[0] + Math.cos(a) * 0.172, WHEEL[1] - HIPS[1] + Math.sin(a) * 0.158, WHEEL[2] - HIPS[2]], hand = (k: number): Seat['pose']['left'] => ({ at: rim(k > 0 ? 0.3 : Math.PI - 0.3), along: [-0.25 * k, 0.35, 1], palm: [-k, 0, 0.35], around: 0.017 });
  return { left: hand(1), right: hand(-1), feet: [[0.14, FLOOR - HIPS[1] + 0.12, 0.76], [-0.14, FLOOR - HIPS[1] + 0.12, 0.76]], look: x, lean: 0.1 };
};
const AIMER = { tag: 'bombardier', face: 'brandt', outfit: 'flyer', eye: [0, -0.02, 9.4], lean: 0.08, ...holding(0.22, 0.42), feet: CROUCHED } as const;
const MEN: readonly Seat[] = [
  sitter({ ...AIMER, seen: 'inside' }), sitter({ ...AIMER, seen: 'outside' }),
  sitter({ tag: 'central_fire_control', face: 'hale', outfit: 'flyer', seen: 'outside', yaw: Math.PI, eye: [0, 1.52, -5.5], lean: 0, ...holding(0.56, 0.34), feet: CROUCHED }),
  sitter({ tag: 'tail_gunner', face: 'veit', outfit: 'flyer', seen: 'outside', yaw: Math.PI, eye: [0, 1.09, -18.72], lean: 0, ...holding(0.42, 0.36), feet: [[0.1, 0.1, 0.5], [-0.1, 0.1, 0.5]] }),
  { group: 'hull', tag: 'co_pilot', at: HIPS, face: 'hale', outfit: 'flyer', pose: flying(0), seen: 'inside', follow: onWheel(HIPS, WHEEL, [WHEEL[0], FLOOR, 8.64], (s) => YOKE.wheel(s)[2], (s) => YOKE.stick(s)[0]) },
  { group: 'hull', tag: 'co_pilot', at: HIPS, face: 'hale', outfit: 'flyer', pose: flying(0), seen: 'outside' },
  { group: 'hull', tag: 'pilot', at: [-HIPS[0], HIPS[1], HIPS[2]], face: 'veit', outfit: 'flyer', pose: flying(0.1), seen: 'outside' },
];
export function buildB29(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  b.outer(() => {
    b.loft(L.fuselage, { z0: FRAME, mat: 'clear', seg: 9, step: 0.3, skip: solidNose });
    noseFrames(b);
    tub(b, L.fuselage, 9.7, 6.4, 0.06, GREEN, { floor: -0.52, ribs: 5, bulkF: false });
    b.loft(L.fuselage, { z0: 6.4, z1: FRAME, mat: 'decal', color: GREEN, inside: true, offset: -0.05, seg: 9, step: 0.5 });
    b.both(() => {
      seat(b, [0.62, -0.42, 7.85], { h: 0.9 });
      b.box(c(0x24282a), [0.62, 0.05, 8.9], [0.66, 0.44, 0.06], [-0.35, 0, 0]);
    });
    b.box(c(0x2b2f2c), [0, -0.12, 9.85], [0.22, 0.3, 0.28]);
  });
  b.both(() => {
    for (const [n, p] of NACELLES) engine(b, n, p);
    b.loft(body([[-6.05, 0.32, 0.03, 0.03, 0.03], [-6.25, 0.32, 0.2, 0.26, 0.26], [-6.6, 0.32, 0.3, 0.4, 0.4], [-6.95, 0.32, 0.2, 0.26, 0.26], [-7.15, 0.32, 0.03, 0.03, 0.03]], 1.3), { mat: 'glass', seg: 7 });
    const top: V3 = [4.35, 0.05, 0.62], axle: V3 = [4.35, 0.71 - def.gearHeight, 0.5], f = fold(sub(axle, top), [0, 0.12, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.71, 0.38, { wheels: 2, inset: 0.42, dia: 0.13 }); for (const x of [-0.3, 0.3]) b.rod(c(0xb9bdbb), [4.35 + x, 0.1, 1.9], [4.35 + x * 0.3, -1.1, 0.6], 0.055); }, 'gear');
  });
  b.own(racked(1), [0, 0, 0], [0, 1, 0], () => b.both(() => {
    for (const [z0, z1] of HOLDS) for (const z of [0.27, 0.73]) for (const y of [-0.42, -0.86]) store(b, 'm64', [0.36, y, z0 + (z1 - z0) * z]);
  }));
  const top: V3 = [0, -0.95, 8.36], axle: V3 = [0, 0.46 - def.gearHeight, 8.5], f = fold(sub(axle, top), [0, 0.12, -1]);
  b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.46, 0.26, { wheels: 2, inset: 0.24, dia: 0.085 }); for (const x of [-0.2, 0.2]) b.rod(c(0xb9bdbb), [x, -1, 7.5], [x * 0.3, -1.75, 8.4], 0.036); }, 'gear');
  b.outer(() => {
    b.sphere({ mat: 'clear' }, [0, 1.42, -5.5], 0.36, [1, 0.8, 1.2], 18);
    b.sphere({ mat: 'clear' }, [0, 1.38, 4.9], 0.24, [1, 0.8, 1], 14);
    const at = (z: number, up: 1 | -1): V3 => { const s = secAt(L.fuselage, z); return [0, up > 0 ? s.y + s.t - 0.03 : s.y - s.b + 0.03, z]; };
    turret(b, at(5.95, 1), 1, 1, 4);
    turret(b, at(-7.4, 1), 1, -1, 2);
    turret(b, at(6.5, -1), -1, 1, 2);
    turret(b, at(-8.7, -1), -1, -1, 2);
    b.lathe(c(0x2a2d2e), [[0.42, 0], [0.42, 0.18], [0.34, 0.34], [0, 0.42]], [0, -1.42, 0.4], [Math.PI / 2, 0, 0], 22);
    const tail = secAt(L.fuselage, -19.4);
    b.sphere({}, [0, tail.y, -19.38], 0.36, [1, 1.05, 0.7], 18);
    for (const x of [0.13, -0.13]) { b.rod({ mat: 'steel' }, [x, 0.66, -19.5], [x, 0.66, -20.15], 0.03, 0.028, 10); b.rod({ mat: 'steel' }, [x, 0.66, -20.1], [x, 0.66, -20.35], 0.017, 0.017, 8); }
    b.loft(body([[-18.36, 0.85, 0.385, 0.3, 0.3, 3], [-18.6, 0.85, 0.375, 0.4, 0.3, 3], [-19.03, 0.85, 0.342, 0.325, 0.3, 3]]), { mat: 'clear', range: [0, 2], capR: { mat: 'clear' }, capF: {} });
    tub(b, L.fuselage, -18.35, -18.98, 0.3, 0x59633f, { floor: 0.24, ribs: 0 });
  });
  light(b, [21.4, 2.01, -1.3], 0xff3020, 0.06);
  light(b, [-21.4, 2.01, -1.3], 0x30e060, 0.06);
  pitot(b, [0.35, -1.2, 8.9], 9.5, 0.02);
  b.rod({ mat: 'steel' }, [0, 1.4, 3.6], [0, 2.05, 3.4], 0.025, 0.012);
  b.rod({ mat: 'dark' }, [0, 2.03, 3.4], [0, 6.2, -17.2], 0.007, 0.007, 4);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: MEN };
}

function cockpit(b: AirBuilder, def: AirDef): void {
  const rows: [Dial, x: number, y: number, r: number][] = [
    [US.speed(def.vne), -0.224, 0.105, 0.045], [US.gyro, -0.112, 0.105, 0.045], [US.horizon, 0, 0.105, 0.045], [US.alt, 0.112, 0.105, 0.045], [US.climb, 0.224, 0.105, 0.045],
    [US.turn, -0.224, -0.007, 0.045], [US.boost, -0.112, -0.007, 0.045], [US.rpm(2800), 0, -0.007, 0.045], [US.clock, 0.112, -0.007, 0.045], [US.g, 0.224, -0.007, 0.045],
    [US.fuel(9000, 1500), -0.224, -0.119, 0.045], [US.oil, -0.112, -0.119, 0.045], [US.oilTemp, 0, -0.119, 0.045], [US.suction, 0.112, -0.119, 0.045], [US.volts, 0.224, -0.119, 0.045],
  ];
  const board = (x: number) => facing([x, def.cockpit[1], def.cockpit[2]], 0.66, 0.49, 0.6), own = board(0.62);
  for (const { s } of [own, board(-0.62)]) for (const [d, x, y, r] of rows) gauge(b, s, x, y, r, d, null);
  b.cabin = {
    id: 'b29', reach: 2.2, shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o: own.o, n: own.s(0, 0).n } }, dials: rows.map(([, x, y, r]) => ({ p: own.s(x, y).p, r })),
    moves: {
      stick: YOKE.stick, wheel: YOKE.wheel, stick_r: YOKE.stick, wheel_r: YOKE.wheel,
      throttle: (s) => [-0.5 + Math.min(1.1, s.throttle) * 0.9, 0, 0],
      pedal_l: (s) => [-s.stick.y * 0.28, 0, 0],
      pedal_r: (s) => [s.stick.y * 0.28, 0, 0],
    },
    rides: { wheel: 'stick', wheel_r: 'stick_r' },
  };
  for (const m of def.weapons[0].muzzles) barrel(b, m, 0.018, 0.4);
}
